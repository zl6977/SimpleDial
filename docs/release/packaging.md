# SimpleDial

## Packaging and submitting to Firefox Add-ons

Run `python3 build.py` from the repository root. The Firefox submission package is `dist/SimpleDial.xpi`. It contains the extension’s source files and runtime assets.

When AMO asks for source code, attach `dist/SimpleDial-source.zip` from the same build. It includes the extension source, documentation, and build script. Reviewers can extract it and run `python3 build.py --no-source` to rebuild the XPI. [Mozilla’s source code submission guide](https://extensionworkshop.com/documentation/publish/source-code-submission/)

### Test in Firefox

1. In Firefox, open `about:debugging`, select **This Firefox → Load Temporary Add-on**, and choose `dist/SimpleDial.xpi`. Firefox removes the temporary installation on restart. [Mozilla’s temporary installation guide](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)
2. Open a new tab after a fresh install and check that SimpleDial shows one starter card. Test card editing and configuration import and export. Test toolbar capture on an HTTP or HTTPS page, then enable remote images and test card-editor capture on an HTTPS card.
3. Test WebDAV upload and download against a test server. Check the requested host access and Firefox’s optional data prompts. Use a signed build to verify that settings persist after restarting Firefox.

### Submit to Firefox Add-ons (AMO)

1. Add the release notes in both languages to the [changelog](CHANGELOG.md).
2. Prepare the listing for **SimpleDial** using the [English description](listing.en.md), [Simplified Chinese description](listing.zh-CN.md), and [128 px icon](../../extension/icons/128.png). Capture the Firefox new-tab page using public sample sites.
3. Publish [Privacy and permissions](privacy-and-permissions.md) at a stable public URL. Use it for the listing’s privacy policy and to explain permission prompts in the review notes. Include steps to reproduce optional features if needed.
4. Upload `dist/SimpleDial.xpi` in the AMO Developer Hub. For an existing listing, submit it as a new version. For a new public listing, choose **On this site**. [Mozilla’s submission guide](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/)

### Chrome Web Store

The same build also produces `dist/SimpleDial-chrome.zip`. To test it, extract the ZIP, enable Developer mode at `chrome://extensions`, and select the extracted folder with **Load unpacked**. Check the new-tab override, both screenshot options, settings after restart, and WebDAV before uploading the ZIP to the Chrome Web Store.

For the Chrome listing, prepare a 1280 × 800 screenshot using public sample sites. Suggested single-purpose statement — “A customizable new tab page for saving and opening website shortcuts.” [Chrome Web Store listing guide](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)

## Firefox 附加组件打包与提交

在项目根目录运行 `python3 build.py`。Firefox 提交包为 `dist/SimpleDial.xpi`，内含扩展源码和运行所需的资源。

AMO 要求上传源码时，提交同一次构建生成的 `dist/SimpleDial-source.zip`。其中包含扩展源码、文档和构建脚本。审核人员可解压后运行 `python3 build.py --no-source` 重建 XPI。 [Mozilla 源码提交指南](https://extensionworkshop.com/documentation/publish/source-code-submission/)

### 在 Firefox 中试装

1. 在 Firefox 打开 `about:debugging`，选择「此 Firefox → 临时载入附加组件」，然后选择 `dist/SimpleDial.xpi`。重启 Firefox 会结束临时安装。 [Mozilla 临时安装指南](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)
2. 全新安装后打开新标签页，确认显示一张示例卡片。检查卡片编辑和配置导入导出。在 HTTP 或 HTTPS 页面测试工具栏截图，再启用远程图片并对 HTTPS 卡片测试编辑器截图。
3. 在测试服务器上验证 WebDAV 上传和下载，核对站点权限及 Firefox 可选数据授权提示。使用已签名的版本确认重启 Firefox 后设置仍然保留。

### 提交到 Firefox Add-ons（AMO）

1. 在[更新日志](CHANGELOG.md)顶部添加本次发布的中英文条目。
2. 以 **SimpleDial** 为名称准备商店资料，使用[中文简介](listing.zh-CN.md)、[英文简介](listing.en.md)和 [128 px 图标](../../extension/icons/128.png)。用公开示例网站在 Firefox 中截取实际的新标签页。
3. 将[隐私与权限](privacy-and-permissions.md)发布到长期可访问的公开网页，作为商店隐私政策，并在审核备注中引用其中的权限说明。需要时可附上可选功能的测试步骤。
4. 在 AMO 开发者后台上传 `dist/SimpleDial.xpi`。已有商店条目时提交新版本，首次公开发布时选择 **On this site**。 [Mozilla 提交指南](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/)

### Chrome 网上应用店

同一次构建也会生成 `dist/SimpleDial-chrome.zip`。试装时先解压，在 `chrome://extensions` 开启开发者模式，选择「加载已解压的扩展程序」并打开解压目录。在 Chrome 中检查新标签页、两种截图方式、重启后的设置和 WebDAV，再将 ZIP 上传到 Chrome 网上应用店。

Chrome 商店截图可用公开示例网站制作，尺寸为 1280 × 800。单一用途可填写 “A customizable new tab page for saving and opening website shortcuts.” [Chrome 商店资料指南](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)
