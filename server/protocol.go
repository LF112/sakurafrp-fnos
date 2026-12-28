package main

// NatfrpService 3.1.9 使用的 Protobuf 字段，按 gRPC 的 MessageV1 接口映射
const (
	addTunnel    = 1
	updateTunnel = 2
	deleteTunnel = 3
	clearTunnels = 4

	tunnelIdle    = 0
	tunnelRunning = 2
	tunnelCrashed = 4
)

type tunnelUpdate struct {
	Action int32        `protobuf:"varint,1,opt,name=action,proto3"`
	Tunnel *localTunnel `protobuf:"bytes,2,opt,name=tunnel,proto3"`
}

// 读取本机实际转发地址和运行状态，忽略可能含有凭据的 extra
type localTunnel struct {
	ID      int32  `protobuf:"varint,1,opt,name=id,proto3" json:"id"`
	Name    string `protobuf:"bytes,3,opt,name=name,proto3" json:"name"`
	Type    string `protobuf:"bytes,4,opt,name=type,proto3" json:"type"`
	Note    string `protobuf:"bytes,5,opt,name=note,proto3" json:"note"`
	Enabled bool   `protobuf:"varint,8,opt,name=enabled,proto3" json:"enabled"`
	State   int32  `protobuf:"varint,9,opt,name=state,proto3" json:"state"`
	IP      string `protobuf:"bytes,10,opt,name=local_ip,proto3" json:"local_ip"`
	Port    int32  `protobuf:"varint,11,opt,name=local_port,proto3" json:"local_port"`
	Remote  string `protobuf:"bytes,12,opt,name=remote,proto3" json:"remote"`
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

// UpdateConfig 会整体替换这些选项，密码为空时保留原密钥
type serviceConfig struct {
	BypassProxy    bool   `protobuf:"varint,1,opt,name=bypass_proxy,proto3"`
	UpdateInterval int32  `protobuf:"varint,2,opt,name=update_interval,proto3"`
	Remote         bool   `protobuf:"varint,3,opt,name=remote_management,proto3"`
	Password       string `protobuf:"bytes,4,opt,name=remote_management_key,proto3"`
	TLS            bool   `protobuf:"varint,5,opt,name=frpc_force_tls,proto3"`
	Level          string `protobuf:"bytes,6,opt,name=frpc_log_level,proto3"`
	AllowConfig    bool   `protobuf:"varint,7,opt,name=remote_mgmt_allow_config,proto3"`
	AllowUpdate    bool   `protobuf:"varint,8,opt,name=remote_mgmt_allow_update,proto3"`
	TrafficOpt     int32  `protobuf:"varint,9,opt,name=frpc_traffic_opt,proto3"`
}

func (c *serviceConfig) Reset()       { *c = serviceConfig{} }
func (*serviceConfig) String() string { return "ServiceConfig" }
func (*serviceConfig) ProtoMessage()  {}
