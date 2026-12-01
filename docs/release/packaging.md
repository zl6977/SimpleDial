# Packaging Firefox and Chrome extensions

Run `python3 build.py` from the repository root. Upload `dist/SimpleDial-chrome.zip` to the Chrome Web Store or `dist/SimpleDial.xpi` to Firefox Add-ons. To test the Chrome build locally, extract the ZIP, enable Developer mode at `chrome://extensions`, click **Load unpacked**, and select the folder containing `manifest.json`.

## Store materials

- For each release, add an entry in both languages at the top of the [changelog](CHANGELOG.md).
- Use **SimpleDial** as the product name. The short and full store descriptions are available in [English](listing.en.md) and [Simplified Chinese](listing.zh-CN.md).
- Use the [128 px icon](../../extension/icons/128.png). Add a few public websites to a test configuration and take a 1280 × 800 screenshot of the actual new tab page. Check that the screenshot contains no private URLs, account details, or signed-in content. [Chrome Web Store asset guidelines](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)
- Publish the [privacy notice](privacy.md) at a stable public URL. Enter that URL, the publisher details, and the support contact information in the developer dashboard.
- Suggested single-purpose statement — “A customizable new tab page for saving and opening website shortcuts.”

## Permission justifications

| Permission | Justification |
|---|---|
| `storage` | Saves the user's shortcuts, layout, language, and configuration locally. |
| `unlimitedStorage` | Stores user-selected images, page thumbnails, and local restore points that can exceed the default quota. |
| `activeTab` | Captures the current page when the user clicks the toolbar action. |
| Optional host access | WebDAV requests access to the selected server. Refreshing a card thumbnail requests all-site access to capture the visible page in a temporary window. |

In Chrome, refreshing a card thumbnail briefly opens a separate window. Before submitting, test that the extension replaces Chrome’s new tab page, captures screenshots from the toolbar and the card editor, retains settings after a restart, and can upload and download a file on your WebDAV test server. Source code and dependencies are included in the packages.

# Firefox 和 Chrome 扩展打包

在项目根目录运行 `python3 build.py`。商店上传包是 `dist/SimpleDial-chrome.zip`，Firefox 安装包是 `dist/SimpleDial.xpi`。本机试装 Chrome 版时，解压 ZIP，在 `chrome://extensions` 开启开发者模式，点击“加载已解压的扩展程序”并选择包含 manifest.json 的解压目录。

## 商店资料

- 发版时，在 [更新日志](CHANGELOG.md) 顶部添加该版本的中英文条目。
- 产品名为 SimpleDial。中英文商店短简介和正文分别见同目录的 listing.zh-CN.md 和 listing.en.md。
- 商店图标使用 extension/icons/128.png。请在测试配置中添加几个可公开展示的网站，用实际新标签页截取一张 1280 × 800 的截图。检查图片中是否含有私人网址、账号信息或已登录网页内容。[Chrome 商店素材要求](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)
- 将 privacy.md 发布到长期可访问的公开网页，在开发者后台填写其 URL、发布者资料和支持联系方式。
- 单一用途可填写 “A customizable new tab page for saving and opening website shortcuts.”

## 权限用途

| 权限 | 审核说明 |
|---|---|
| storage | Saves the user's shortcuts, layout, language, and configuration locally. |
| unlimitedStorage | Stores user-selected images, page thumbnails, and local restore points that can exceed the default quota. |
| activeTab | Captures the current page when the user clicks the toolbar action. |
| Optional host access | WebDAV requests access to the selected server. Refreshing a card thumbnail requests all-site access to capture the visible page in a temporary window. |

Chrome 的截图刷新会短暂打开一个独立窗口。提交前用真实 Chrome 检查新标签页接管、工具栏截图、右键刷新、重启后的设置，以及对自己的 WebDAV 测试文件上传和下载。源码和依赖均随包提供。
