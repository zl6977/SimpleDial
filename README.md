# SimpleDial

SimpleDial is a customizable new-tab page with website cards, thumbnails, and JSON backups.

## Source layout / 源码结构

| Module / 模块 | Responsibility / 职责 |
|---|---|
| [new-tab.js](extension/new-tab.js), [settings.js](extension/settings.js) | New-tab grid, paging, drag-and-drop, and settings. 新标签页网格、分页、拖拽和设置界面。 |
| [cards.js](extension/cards.js) | Card rules and editor. The new-tab page starts the editor explicitly. 卡片操作规则和编辑器，由新标签页启动编辑器。 |
| [config.js](extension/config.js) | Configuration schema, validation, initialization, and local storage. 配置结构、校验、初始化和本地存储。 |
| [background.js](extension/background.js) | Browser events, first-install initialization, and toolbar and editor screenshot requests. 浏览器事件、首次安装初始化，以及工具栏和编辑器截图请求。 |
| [backup.js](extension/backup.js), [webdav.js](extension/webdav.js) | Backup format, legacy import, local restore points, and WebDAV transfers. 备份格式、旧版导入、本地恢复点及 WebDAV 传输。 |
| [i18n.js](extension/i18n.js), [images.js](extension/images.js), [urls.js](extension/urls.js), [permissions.js](extension/permissions.js) | Translations, image loading, web URL validation, and browser consent. 翻译、图片加载、网页地址校验和浏览器授权。 |

Run `python3 build.py` to build the Firefox and Chrome packages. 在项目根目录运行 `python3 build.py` 即可生成 Firefox 和 Chrome 安装包。

From a Git checkout, the same command also creates `dist/SimpleDial-source.zip` for AMO. It packages the working-tree contents of Git-tracked files outside `dist/`, including files staged for addition. To rebuild the install packages from the extracted source ZIP, run `python3 build.py --no-source` with Python 3.8 or later. The rebuild uses the Python standard library.

在 Git 工作区运行同一命令也会生成供 AMO 提交的 `dist/SimpleDial-source.zip`。源码包读取 Git 已跟踪文件的当前内容，包括已暂存的新文件，并排除 `dist/`。从源码包重建安装包时，解压后使用 Python 3.8 或更高版本运行 `python3 build.py --no-source`，只需 Python 标准库。

## Release materials

| File | Purpose |
|---|---|
| [CHANGELOG.md](docs/release/CHANGELOG.md) | User-facing release notes in English and Simplified Chinese, newest version first. Each release version matches the `version` field in `extension/manifest.json`. |
| [sample-config.json](docs/release/sample-config.json) | Sample configuration linked from the changelog. Import it to try the card layout. |
| [listing.zh-CN.md](docs/release/listing.zh-CN.md) / [listing.en.md](docs/release/listing.en.md) | Short and full store descriptions. |
| [Privacy and permissions](docs/release/privacy-and-permissions.md) | Publish this notice at a stable public URL and enter that URL in the developer dashboard. |
| [packaging.md](docs/release/packaging.md) | Packaging and submission steps for Firefox and Chrome. |

## 发布资料索引

| 文件 | 用途 |
|---|---|
| [CHANGELOG.md](docs/release/CHANGELOG.md) | 面向用户的更新日志，中英双语，条目按版本从新到旧排列，版本号与 extension/manifest.json 的 `version` 一致 |
| [sample-config.json](docs/release/sample-config.json) | CHANGELOG 中引用的样例配置，供用户导入体验卡片布局 |
| [listing.zh-CN.md](docs/release/listing.zh-CN.md) / [listing.en.md](docs/release/listing.en.md) | 商店一句话简介与正文 |
| [隐私与权限](docs/release/privacy-and-permissions.md) | 发布到长期可访问的公开网页后，在开发者后台填写其 URL |
| [packaging.md](docs/release/packaging.md) | 打包与提交步骤，Firefox 与 Chrome 通用 |
