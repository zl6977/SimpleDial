# SimpleDial changelog / 更新日志

记录各版本对用户可见的变化，新版本条目追加在最前面。

## 2612.3

### English

- **Card addresses** are saved as entered. Cards can open full addresses such as `about:blank`, `ftp://`, and `mailto:` when the browser supports them. Cards disable links for `javascript:`, `data:`, and `vbscript:` addresses. Card-editor screenshots, remote images, and WebDAV transfers require HTTPS. The toolbar can capture the current HTTP or HTTPS page.
- **Backup fields** use `cards` for the card list and `preferences.cards` for default card appearance. Import also accepts older backups that use `dials` or store default card appearance under `preferences.bookmarks` or `preferences.dials`.

- **Backups** are available under **Settings → Backup**, including file import, pasted JSON, and WebDAV upload and download.

### 简体中文

- **卡片地址**按原文保存。浏览器支持时，卡片可打开 `about:blank`、`ftp://` 和 `mailto:` 等完整地址。`javascript:`、`data:` 和 `vbscript:` 地址无法通过卡片打开。卡片编辑器截图、远程图片和 WebDAV 传输需要 HTTPS。工具栏可以截取当前 HTTP 或 HTTPS 页面。
- **备份字段**使用 `cards` 保存卡片列表，使用 `preferences.cards` 保存默认卡片外观。导入也支持使用 `dials` 的旧备份，以及保存在 `preferences.bookmarks` 或 `preferences.dials` 里的旧版默认外观设置。

- **备份**入口位于「设置 → 备份」，支持文件导入、粘贴 JSON，以及 WebDAV 上传和下载。

## 2612.2

### English

- The card editor previews thumbnails stored as local image data, including uploaded images and saved website screenshots. Selecting a new image updates the preview. Click Save to apply it.

### 简体中文

- 卡片编辑框会显示保存在本地的缩略图，包括上传的图片和已保存的网页截图。选择新图片后会更新预览，点击「保存」才会应用。

## 2612.1

### English

- **Per-card appearance**: Right-click a card to set its background color, thumbnail ratio, and title visibility. Reset the background to the theme color, or let the ratio and title follow your layout defaults.
- **Thumbnails and screenshots**: Website screenshots require the HTTPS image setting in **Settings → Background**. The browser requests site access when you click “Use website screenshot” if permission is needed. Feedback appears below the button, and thumbnail changes take effect when you click Save.
- **Site groups**: Create, rename, or delete groups in Settings, and move cards between them in the card editor. Deleting a group moves its cards to the default group. Each group remembers its page within the current tab.
- **Import from pasted text**: Paste configuration JSON under **Settings → Backup & sync**, or import it from a file. Both methods create a local restore point before replacing the current configuration.
- **Dialog and save controls**: Drag Settings and Edit site by their title bars. Layout and background saves display feedback beside the corresponding button.
- **Numeric fields**: Values are right-aligned in settings and the card editor, making spacing, widths, and ratios easier to compare.
- **Date-based versions**: The version format is now `YYMM.sequence`. Version `2612.1` is the first release of December 2026.

#### Try the sample

Download the [SimpleDial sample configuration](sample-config.json). In the current version, go to **Settings → Backup** and select **Import from file** or **Import from pasted text**. Confirming the import replaces your current cards and layout settings after creating a local restore point. The sample includes eight public sites with HTTPS logos, including GitHub, Google Translate, and Bilibili. To display the logos, turn on **Allow HTTPS backgrounds, thumbnails, and website screenshots** under **Settings → Background**.

### 简体中文

- **单张卡片外观**：右键编辑卡片，可单独设置背景色、缩略图宽高比和标题显示。背景色可以恢复为主题默认色，宽高比和标题显示可以沿用布局默认值。
- **缩略图与网页截图**：使用网页截图前，需在 **设置 → 背景** 开启 HTTPS 图片选项。点击「使用网页截图」时，浏览器会按需请求网站访问权限。提示显示在按钮下方，缩略图改动在点击「保存」后生效。
- **网站分组**：可在设置中创建、重命名或删除分组，也可在卡片编辑框中更改所属分组。删除分组时，其中的卡片会移到默认组。各分组会在当前标签页内记住页码。
- **粘贴文本导入**：在 **设置 → 备份与同步** 中可粘贴配置 JSON，也可从文件导入。两种方式都会在替换当前配置前创建本地恢复点。
- **对话框与保存提示**：按住标题栏可拖动设置窗口和「编辑网站」对话框。保存布局或背景后，提示会显示在对应的按钮旁。
- **数字输入**：设置和卡片编辑框中的数字右对齐，便于比较间距、宽度和比例。
- **日期版本号**：版本格式改为 `YYMM.序号`，`2612.1` 表示 2026 年 12 月首次发版。

#### 试用样例

下载 [SimpleDial 样例配置](sample-config.json)，在当前版本的「设置 → 备份」中选择「从文件导入」或「从粘贴文本导入」。确认后，SimpleDial 会先创建本地恢复点，再替换当前卡片和布局设置。样例包含 GitHub、Google 翻译、哔哩哔哩等八个公开网站和 HTTPS Logo。要显示 Logo，请在 **设置 → 背景** 开启「允许 HTTPS 背景、缩略图和网页截图」。
