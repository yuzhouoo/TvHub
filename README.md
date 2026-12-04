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
