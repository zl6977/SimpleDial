# SimpleDial

## Privacy and permissions

SimpleDial is disabled in private windows. It has no analytics or developer-operated sync service.

### When SimpleDial takes a screenshot

Opening pages and switching tabs do not trigger screenshots. SimpleDial does not monitor your browsing in real time or keep a browsing history. When you click the toolbar button on an HTTP or HTTPS page, it captures the visible part of that page once and saves it locally as the card’s thumbnail. If a card already exists for that address, the new screenshot replaces its thumbnail.

With remote images enabled, you can choose **Use website screenshot** for a card with a saved HTTPS address. SimpleDial briefly opens the address, captures the page once, and closes it. The screenshot is saved to the card when you click **Save**.

### Browser permissions

Firefox and Chrome share these permissions.

| Permission | What it is used for |
| --- | --- |
| Local storage (`storage`) | Keeps saved addresses, titles, thumbnails, backgrounds, settings, and up to five restore points on your device. |
| Expanded storage quota (`unlimitedStorage`) | Makes room for local images, screenshots, and restore points that may exceed the default quota. |
| Temporary tab access (`activeTab`) | Lets the toolbar button read the current tab’s address and title and capture its visible content. |
| Optional WebDAV host access | When you upload or download a backup, SimpleDial asks you to confirm the HTTPS file address and requests access to that host. An upload sends your cards, saved images, and portable settings. |

#### Firefox

When you choose **Use website screenshot** in the card editor, SimpleDial requests optional all-site access (`<all_urls>`) to take a screenshot in a separate tab that it opens in the background.

Firefox also asks for consent for these optional data categories.

| Category | When Firefox asks |
| --- | --- |
| Authentication information | When your WebDAV upload or download uses a username or password. SimpleDial sends the credentials to the selected server for authentication. |
| Website content | When you upload a WebDAV backup that may contain saved webpage content, such as screenshots. |
| Browsing activity | When you enable remote images in SimpleDial. The same consent applies when the card editor opens a website to refresh its screenshot. |

#### Chrome

When you choose **Use website screenshot** in the card editor, SimpleDial requests optional all-site access (`<all_urls>`) to take a screenshot in a separate window that it opens briefly.

### Data and controls

- **Screenshots and restore points.** A screenshot can show content visible on a signed-in page. Right-click a card to remove its thumbnail or delete it. Earlier copies may remain in local restore points.
- **Remote images.** Displaying a remote thumbnail or background sends a request to its image host. Chrome enables remote images by default. Firefox leaves them off by default. Use **Settings → Background** to change this setting.
- **WebDAV credentials.** SimpleDial remembers the server address and username on your device. Closing settings clears the password field. If you choose to remember the password, it stays in browser memory for the current session. Uncheck the option to clear the remembered password. Backup files exclude WebDAV credentials. You manage your exported files and server copies.

## 隐私与权限

SimpleDial 在隐私窗口中禁用。扩展没有使用情况分析或由开发者运营的同步服务。

### 什么时候会截图

打开网页或切换标签页不会触发截图。SimpleDial 不会实时监控你浏览的页面，也不会记录浏览历史。在 HTTP 或 HTTPS 页面点击工具栏图标时，扩展会截取一次该页面的可见区域，并将截图保存在本机作为卡片缩略图。如果该网址已有卡片，这次截图会替换原来的缩略图。

启用远程图片后，你可以为已保存 HTTPS 地址的卡片选择「使用网页截图」。扩展会临时打开该网址，截取页面一次，随后关闭它。点击「保存」后，截图才会写入卡片。

### 浏览器权限

Firefox 和 Chrome 共用以下权限。

| 权限 | 用途 |
| --- | --- |
| 本地存储（`storage`） | 在你的设备上保存网站地址、标题、缩略图、背景、设置和最多五个恢复点。 |
| 扩展存储配额（`unlimitedStorage`） | 为可能超出默认配额的本地图片、网页截图和恢复点提供空间。 |
| 临时访问当前标签页（`activeTab`） | 允许工具栏截图功能读取当前标签页的地址和标题，并截取页面的可见区域。 |
| 可选的 WebDAV 主机访问权限 | 上传或下载备份时，SimpleDial 会请你确认 HTTPS 文件地址，并申请访问该主机。上传内容包括卡片、已保存的图片和可迁移的设置。 |

#### Firefox

在卡片编辑器中选择「使用网页截图」时，SimpleDial 会申请可选的所有网站访问权限（`<all_urls>`），以便在后台打开独立的标签页并截图。

Firefox 还会就以下可选数据类别请求同意。

| 数据类别 | 请求时机 |
| --- | --- |
| 身份验证信息 | 使用用户名或密码上传或下载 WebDAV 备份时请求。SimpleDial 将凭据发送到你指定的服务器以验证身份。 |
| 网站内容 | 上传可能包含网页截图等已保存网页内容的 WebDAV 备份时请求。 |
| 浏览活动 | 在 SimpleDial 中启用远程图片时请求。从卡片编辑器打开网站刷新截图也需要这项授权。 |

#### Chrome

在卡片编辑器中选择「使用网页截图」时，SimpleDial 会申请可选的所有网站访问权限（`<all_urls>`），以便短暂打开独立窗口并截图。

### 数据管理

- **截图与恢复点。** 截图可能包含已登录页面上的可见内容。右键卡片可清除缩略图或删除卡片。较早的副本可能仍保存在本地恢复点中。
- **远程图片。** 显示远程缩略图或背景时，浏览器会向图片主机发送请求。Chrome 默认开启，Firefox 默认关闭。你可以在「设置 → 背景」更改。
- **WebDAV 凭据。** 服务器地址和用户名保存在本机。关闭设置会清除密码输入框。选择记住密码后，密码会保留在当前浏览器会话的内存中。取消勾选可清除记住的密码。备份文件不包含 WebDAV 凭据。导出的文件和服务器上的副本由你管理。
