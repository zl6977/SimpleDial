# SimpleDial privacy / 隐私说明

## English

SimpleDial stores your saved site addresses, titles, thumbnails, background, settings, and up to five restore points in the browser’s local extension storage. A screenshot may include content visible on a signed-in page. Right-click a card to remove its thumbnail or delete the card. Local restore points may retain earlier copies.

Opening a site or refreshing its screenshot connects to that site. On a fresh installation the HTTPS image preference is enabled. Displaying remote thumbnails and backgrounds contacts their image hosts. Firefox also requires your optional data permission before loading them. You can turn it off there at any time. SimpleDial is disabled in private windows. Those hosts receive ordinary web requests. SimpleDial has no analytics or developer-operated sync service.

WebDAV is optional and requires HTTPS. Each operation identifies the destination for confirmation. Firefox also requests applicable optional data permissions. When you sync, SimpleDial contacts the file address you specify. Uploads include your cards, images stored in the configuration, and portable settings. The extension remembers the endpoint and username locally. The app password is used to authenticate with your server and is cleared from the form when you close settings. Backups and synced configurations exclude WebDAV credentials. You control exported files and remote copies on your server.

## 简体中文

SimpleDial 在浏览器的扩展本地存储中保存网站地址、标题、缩略图、背景、设置及最近五个恢复点。网页截图可能包含已登录页面上的可见内容。右键卡片可清除缩略图或删除卡片，较早的数据可能仍保存在本地恢复点中。

打开网站或刷新截图时，浏览器会访问目标网站。首次安装时，HTTPS 网络图片偏好默认开启。显示网络图片时会访问图片主机；Firefox 还需获得相应的可选数据权限。可随时关闭。扩展在隐私窗口中禁用。SimpleDial 没有使用情况分析或开发者运营的同步服务。

WebDAV 仅支持 HTTPS，每次连接前会显示目标地址并请求确认。Firefox 还会按操作请求相应的可选数据权限。执行同步时，扩展会访问你指定的文件地址。上传内容包括卡片、配置内的图片和可迁移的设置。服务器地址和用户名保存在本机；应用密码用于向你的服务器验证身份，关闭设置后会从表单清除。备份与同步配置不包含 WebDAV 凭据。导出的文件和服务器上的副本由你管理。
