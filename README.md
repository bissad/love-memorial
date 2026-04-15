# Love Memorial

一个可多人共同编辑的恋爱纪念馆网站。  
前端展示内容，后端 API 持久化数据，访问者看到同一份最新内容。

## 功能概览

- 重要日期倒计时（TA 生日、表白纪念日、咚咚生日）
- 时间线（可视化编辑：日期、标题、描述）
- 回忆墙（上传照片 + 时间 + 文案）
- 愿望清单（勾选同步）
- 留言板（公开留言）
- 编辑面板（网页内直接编辑）
- 按分区版本同步（减少全量刷新）

## 项目结构

```text
love-memorial/
├─ site2/               # 前端静态站点
│  ├─ index.html
│  ├─ style.css
│  └─ script.js
└─ api/                 # Node.js API
   ├─ server.js
   ├─ package.json
   └─ site-data.json
```

## 环境要求

- Node.js >= 18（推荐 20）
- Nginx（生产环境推荐）
- Linux / macOS / Windows 均可（部署示例以 Ubuntu 为主）

## 快速启动（本地）

1. 启动 API

```bash
cd api
npm start
```

2. 启动前端静态服务（任选一种）

```bash
cd site2
python3 -m http.server 8080
```

3. 浏览器访问

```text
http://127.0.0.1:8080
```

## 必改配置（他人使用时最重要）

以下值是最常见的“必须改”项。

### 1) 前端 API 地址（必须）

文件：`site2/script.js`

```js
const API_BASE = "http://100.117.243.13:3000";
```

请改成你的后端地址，例如：

- 同机调试：`http://127.0.0.1:3000`
- 局域网：`http://192.168.x.x:3000`
- 公网：`http://你的公网IP:3000` 或 `https://api.yourdomain.com`

### 2) API 监听地址和端口（按部署方式改）

文件：`api/server.js` 已支持环境变量：

- `HOST`（默认 `0.0.0.0`）
- `PORT`（默认 `3000`）
- `MAX_BODY_SIZE_MB`（默认 `25`）

示例：

```bash
HOST=127.0.0.1 PORT=3001 MAX_BODY_SIZE_MB=25 npm start
```

### 3) Nginx 配置里的路径和端口（部署时必须核对）

典型需要改的值：

- 站点根目录：如 `/var/www/site2`
- 反代目标：如 `127.0.0.1:3001`
- 对外端口：如 `8080`（前端）、`3000`（API）
- 上传限制：`client_max_body_size 25m;`

## Ubuntu 部署示例（Nginx + systemd）

> 注意：下面路径、IP、端口请按你自己的机器改。

### 1) systemd 守护 API

文件：`/etc/systemd/system/love-api.service`

```ini
[Unit]
Description=Love Memorial API
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/var/www/api
Environment=HOST=127.0.0.1
Environment=PORT=3001
Environment=MAX_BODY_SIZE_MB=25
ExecStart=/usr/bin/node /var/www/api/server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

执行：

```bash
sudo systemctl daemon-reload
sudo systemctl enable love-api
sudo systemctl restart love-api
sudo systemctl status love-api --no-pager
```

### 2) Nginx

示例：`/etc/nginx/sites-available/default`

```nginx
# 前端
server {
    listen 8080;
    server_name _;

    root /var/www/site2;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }
}

# API
server {
    listen 3000;
    server_name _;
    client_max_body_size 25m;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

执行：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## API 接口

- `GET /health` 健康检查
- `GET /site-meta` 返回 `updatedAt + versions`
- `GET /site-data` 返回全量数据
- `GET /site-data?section=baseInfo|timeline|memories|wishes|guestbook` 返回分区数据
- `PUT /site-data` 保存全量数据

## 同步机制说明

- 首次进入：前端拉取全量 `/site-data`
- 平时轮询：每 12 秒请求 `/site-meta`
- 发现分区版本变化：仅拉变更分区并局部重渲染

## 常见问题

### 1) 能打开网页但保存失败

优先检查：

- `site2/script.js` 的 `API_BASE` 是否正确
- API 是否运行（`curl http://127.0.0.1:3001/health`）
- Nginx 反代是否通（`curl http://127.0.0.1:3000/health`）
- Nginx 是否设置了 `client_max_body_size 25m`

### 2) 上传图片后卡顿

- 减少单次上传数量
- 压缩原图后再上传
- 确认 API 与 Nginx 的 body 限制足够


