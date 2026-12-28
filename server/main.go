package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"sync"
	"syscall"
	"time"
)

const prefix = "/app/dev-futi-sakurafrp"
const certDir = "FrpcWorkingDirectory"

type manager struct {
	sync.Mutex
	target  string
	child   *launcher
	failure string
	acme    acmeConfig
	issuing string
}

// 仅由飞牛网关转发管理员请求
func main() {
	target := os.Getenv("TRIM_APPDEST")
	if target == "" {
		log.Fatal("缺少应用路径")
	}
	if err := os.Chdir(os.Getenv("TRIM_PKGETC")); err != nil {
		log.Fatal(err)
	}
	if err := os.MkdirAll(certDir, 0700); err != nil {
		log.Fatal(err)
	}
	socket := filepath.Join(target, "app.sock")
	os.Remove(socket)
	listener, err := net.Listen("unix", socket)
	if err != nil {
		log.Fatal(err)
	}
	if err = os.Chmod(socket, 0660); err != nil {
		log.Fatal(err)
	}
	cfg, err := loadACME()
	if err != nil {
		log.Fatal(err)
	}
	m := &manager{target: target, acme: cfg}
	mux := http.NewServeMux()
	mux.HandleFunc("GET "+prefix, func(w http.ResponseWriter, r *http.Request) {
		http.ServeFile(w, r, filepath.Join(target, "www", "index.html"))
	})
	mux.Handle("GET "+prefix+"/", http.StripPrefix(prefix, http.FileServer(http.Dir(filepath.Join(target, "www")))))
	mux.HandleFunc("GET "+prefix+"/api/state", m.handleState)
	mux.HandleFunc("GET "+prefix+"/api/network", m.handleNetwork)
	mux.HandleFunc("GET "+prefix+"/api/versions", handleVersions)
	mux.HandleFunc("POST "+prefix+"/api/service", m.handleService)
	mux.HandleFunc("POST "+prefix+"/api/settings", m.handleSettings)
	mux.HandleFunc("POST "+prefix+"/api/remote", m.handleRemote)
	mux.HandleFunc("POST "+prefix+"/api/remote/permissions", m.handlePermissions)
	mux.HandleFunc("POST "+prefix+"/api/password", m.handlePassword)
	mux.HandleFunc("POST "+prefix+"/api/tunnel", m.handleTunnel)
	mux.HandleFunc("POST "+prefix+"/api/tunnel/restart", m.handleRestartTunnel)
	mux.HandleFunc("POST "+prefix+"/api/tunnel/reload", m.handleReload)
	mux.HandleFunc("POST "+prefix+"/api/tunnel/create", m.handleCreateTunnel)
	mux.HandleFunc("POST "+prefix+"/api/tunnel/edit", m.handleEditTunnel)
	mux.HandleFunc("POST "+prefix+"/api/tunnel/migrate", m.handleMigrateTunnel)
	mux.HandleFunc("POST "+prefix+"/api/tunnel/lock", m.handleLockTunnel)
	mux.HandleFunc("POST "+prefix+"/api/tunnel/delete", m.handleDeleteTunnel)
	mux.HandleFunc("POST "+prefix+"/api/certificate", m.handleCertificate)
	mux.HandleFunc("POST "+prefix+"/api/dns", m.handleDNS)
	mux.HandleFunc("POST "+prefix+"/api/acme", m.handleACME)
	mux.HandleFunc("POST "+prefix+"/api/backup", m.handleBackup)
	mux.HandleFunc("POST "+prefix+"/api/restore", m.handleRestore)
	srv := &http.Server{ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if r.Header.Get("X-Trim-Isadmin") != "true" {
			http.Error(w, "请使用飞牛管理员账号打开应用", 403)
			return
		}
		if r.Method == "POST" && r.Header.Get("Content-Type") != "application/json" {
			http.Error(w, "请求格式错误", 415)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 8<<20)
		mux.ServeHTTP(w, r)
	})}
	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()
	go m.renew(ctx)
	m.Lock()
	if _, err := os.Stat("paused"); errors.Is(err, os.ErrNotExist) {
		cfg, err := readSettings()
		if err != nil {
			m.failure = err.Error()
		} else if cfg.Token != "" {
			if err = m.start(); err != nil {
				m.failure = err.Error()
			}
		}
	}
	m.Unlock()
	go func() {
		if err := srv.Serve(listener); !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()
	<-ctx.Done()
	srv.Close()
	m.Lock()
	m.stop()
	m.Unlock()
}

// 解析管理请求
func decode(w http.ResponseWriter, r *http.Request, dst interface{}) bool {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		http.Error(w, "请求内容无效或文件过大", 400)
		return false
	}
	return true
}

// 响应管理操作
func respond(w http.ResponseWriter, v interface{}, err error) {
	if err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

// 在同一目录替换文件，避免写入中断损坏已有配置
func writeFile(path string, data []byte) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".sakura-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(data)
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), path)
}
