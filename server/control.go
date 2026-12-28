package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/protoadapt"
	"google.golang.org/protobuf/types/known/emptypb"
)

// 启动器通过 Unix Socket 推送本机状态，账户在线状态可能来自其他设备
type control struct {
	conn    *grpc.ClientConn
	tunnels map[int32]*localTunnel
	stats   map[int32]*traffic
}

// 每次订阅先收到完整快照，后续只更新变化的隧道
func (m *manager) watch(ctx context.Context, c *control) {
	go subscribe(ctx, c.conn, "StreamTunnels", func(update *tunnelUpdate) {
		m.Lock()
		defer m.Unlock()
		if update == nil {
			c.tunnels = nil
			return
		}
		if update.Action == clearTunnels || c.tunnels == nil {
			c.tunnels = make(map[int32]*localTunnel)
			c.stats = make(map[int32]*traffic)
		}
		switch update.Action {
		case addTunnel, updateTunnel:
			t := update.Tunnel
			c.tunnels[t.ID] = t
			if !t.Enabled {
				delete(c.stats, t.ID)
			}
		case deleteTunnel:
			delete(c.tunnels, update.Tunnel.ID)
			delete(c.stats, update.Tunnel.ID)
		}
	})
	go subscribe(ctx, c.conn, "StreamStats", func(update *statsUpdate) {
		m.Lock()
		defer m.Unlock()
		if update == nil {
			c.stats = make(map[int32]*traffic)
			return
		}
		for id, stats := range update.Tunnels {
			c.stats[id] = stats
		}
	})
}

// 启动器进程创建后才会开始监听，连接就绪前由 gRPC 等待
func subscribe[T interface{}](ctx context.Context, conn *grpc.ClientConn, method string, receive func(*T)) {
	for ctx.Err() == nil {
		stream, err := conn.NewStream(ctx, &grpc.StreamDesc{ServerStreams: true}, "/NatfrpService/"+method, grpc.WaitForReady(true))
		if err == nil {
			err = stream.SendMsg(&emptypb.Empty{})
		}
		if err == nil {
			err = stream.CloseSend()
		}
		for err == nil {
			msg := new(T)
			err = stream.RecvMsg(msg)
			if err == nil {
				receive(msg)
			}
		}
		receive(nil)
		select {
		case <-ctx.Done():
			return
		case <-time.After(time.Second):
		}
	}
}

// 只允许管理器定义的本机操作，启动器的原始消息不透传给前端
func (m *manager) invoke(ctx context.Context, method string, request protoadapt.MessageV1) error {
	if m.child == nil {
		return errors.New("请先启动启动器")
	}
	ctx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	err := m.child.conn.Invoke(ctx, "/NatfrpService/"+method, request, &emptypb.Empty{})
	if err != nil {
		return errors.New("启动器操作失败：" + status.Convert(err).Message())
	}
	return nil
}

// 从账户重新加载本机隧道列表，不重启启动器
func (m *manager) handleReload(w http.ResponseWriter, r *http.Request) {
	m.Lock()
	defer m.Unlock()
	respond(w, true, m.invoke(r.Context(), "ReloadTunnels", &emptypb.Empty{}))
}

// 当前管理连接可能经过目标隧道，断线后仍需在本机完成重启
func (m *manager) handleRestartTunnel(w http.ResponseWriter, r *http.Request) {
	var body struct{ ID int32 }
	if !decode(w, r, &body) {
		return
	}
	if body.ID <= 0 {
		http.Error(w, "隧道 ID 无效", 400)
		return
	}
	respond(w, true, m.restartTunnel(context.WithoutCancel(r.Context()), body.ID))
}

// 启动器没有单独的重启指令，等旧进程退出后再启用同一条隧道
func (m *manager) restartTunnel(ctx context.Context, id int32) error {
	m.Lock()
	defer m.Unlock()
	child := m.child
	if child == nil {
		return errors.New("请先启动启动器")
	}
	t := child.tunnels[id]
	if t == nil || !t.Enabled || (t.State != tunnelRunning && t.State != tunnelCrashed) {
		return errors.New("隧道当前无法重启，请刷新本机状态")
	}
	if err := m.setAutoStart(ctx, int(id), false); err != nil {
		return err
	}
	deadline := time.Now().Add(12 * time.Second)
	for time.Now().Before(deadline) {
		// 状态订阅也需要持锁写入快照
		m.Unlock()
		time.Sleep(100 * time.Millisecond)
		m.Lock()
		if m.child != child {
			return errors.New("启动器已切换，请检查隧道状态")
		}
		t = child.tunnels[id]
		if t != nil && !t.Enabled && (t.State == tunnelIdle || t.State == tunnelCrashed) {
			if err := m.setAutoStart(ctx, int(id), true); err != nil {
				return fmt.Errorf("隧道已停止，请手动启动：%w", err)
			}
			return nil
		}
	}
	return errors.New("等待隧道停止超时，请检查本机状态和自启设置")
}

// 新密码仅通过私有套接字交给启动器派生密钥，避免出现在进程参数中
func (m *manager) updateService(ctx context.Context, cfg settings, password string) error {
	return m.invoke(ctx, "UpdateConfig", &serviceConfig{
		BypassProxy: cfg.Proxy != "system", UpdateInterval: cfg.UpdateInterval,
		Remote: cfg.Remote, Password: password, AllowConfig: cfg.AllowConfig, AllowUpdate: cfg.AllowUpdate,
		TLS: cfg.TLS, Level: cfg.Level, TrafficOpt: cfg.TrafficOpt,
	})
}
