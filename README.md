# TvHub 片源管理服务

面向 FongMi/TV 和支持 TVBox type=1 的客户端。Docker 自托管，不再构建 Android APK 或部署 Cloudflare Workers。

## 启动
复制 .env.example 为 .env，设置两个独立强密码，然后运行：

    docker compose up -d --build

打开 http://NAS-IP:8787/admin，输入 ADMIN_PASSWORD 管理片源。
在 FongMi 中填入 http://NAS-IP:8787/api/tvbox/config?pwd=订阅密码。

支持新增、编辑、删除、排序、批量启停、JSON 导入及备份。保存后写入 Docker 命名卷，客户端刷新订阅后生效。仅导出启用的 CMS type=1 片源。客户端直接访问上游，NAS 不代理视频。仅使用有权访问的资源。
管理页和订阅请通过可信局域网、VPN 或 HTTPS 使用。不要公开暴露 HTTP 管理端口。不要把 .env 提交到仓库。

健康检查：/health。备份可通过管理页导出。不要删除 tvhub-data 卷。
旧网页及 Android 源码暂留历史用途，不进入 Docker 镜像。

管理页支持多个订阅 Host（默认内网、外网两项，可新增、删除和填写备注），共用一个订阅密码，每项独立生成和复制完整地址。Host 列表保存在当前浏览器，自动迁移旧的单 Host 配置，密码不持久化。片源测速从服务端发起，支持单项和全部测试（4 并发），8 秒超时，仅测试公网 IPv4，不跟随重定向，显示 HTTP 响应头延迟而非视频速度。

## 弹幕订阅
管理页可启用弹幕并分别保存内网、外网完整 FongMi API 地址（例如 `http://NAS-IP:9321/TOKEN/danmaku`）。配置保存至 `/data/danmaku.json`，不改变片源配置。每个订阅 Host 可选择内网或外网弹幕，外网地址会增加 `profile=external` 参数，旧地址默认内网。未启用或所选接口为空时不输出 `danmaku`。外网客户端需要能直接访问外网弹幕服务，TvHub 不代理弹幕。客户端手动设置的弹幕接口可能覆盖订阅配置。
