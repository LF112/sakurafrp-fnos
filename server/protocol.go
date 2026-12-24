package main

// NatfrpService 3.1.9 使用的 Protobuf 字段，按 gRPC 的 MessageV1 接口映射
const (
	addTunnel    = 1
	updateTunnel = 2
	deleteTunnel = 3
	clearTunnels = 4
)

type tunnelUpdate struct {
	Action int32        `protobuf:"varint,1,opt,name=action,proto3"`
	Tunnel *localTunnel `protobuf:"bytes,2,opt,name=tunnel,proto3"`
}

// 仅接收运行状态和名称，忽略含有凭据的 extra 等云端字段
type localTunnel struct {
	ID      int32  `protobuf:"varint,1,opt,name=id,proto3" json:"id"`
	Name    string `protobuf:"bytes,3,opt,name=name,proto3" json:"name"`
	Enabled bool   `protobuf:"varint,8,opt,name=enabled,proto3" json:"enabled"`
	State   int32  `protobuf:"varint,9,opt,name=state,proto3" json:"state"`
}

type statsUpdate struct {
	Tunnels map[int32]*traffic `protobuf:"bytes,1,rep,name=tunnels,proto3" protobuf_key:"varint,1,opt,name=key,proto3" protobuf_val:"bytes,2,opt,name=value,proto3"`
}

type traffic struct {
	Upload      int64 `protobuf:"varint,1,opt,name=total_ul,proto3" json:"upload"`
	Download    int64 `protobuf:"varint,2,opt,name=total_dl,proto3" json:"download"`
	Connections int32 `protobuf:"varint,3,opt,name=connections,proto3" json:"connections"`
}

func (t *tunnelUpdate) Reset()       { *t = tunnelUpdate{} }
func (*tunnelUpdate) String() string { return "TunnelUpdate" }
func (*tunnelUpdate) ProtoMessage()  {}
func (t *localTunnel) Reset()        { *t = localTunnel{} }
func (*localTunnel) String() string  { return "Tunnel" }
func (*localTunnel) ProtoMessage()   {}
func (s *statsUpdate) Reset()        { *s = statsUpdate{} }
func (*statsUpdate) String() string  { return "StatsUpdate" }
func (*statsUpdate) ProtoMessage()   {}
func (s *traffic) Reset()            { *s = traffic{} }
func (*traffic) String() string      { return "StatsEntry" }
func (*traffic) ProtoMessage()       {}
