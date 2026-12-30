# LX Music Mobile · 小米背屏版

基于 [lyswhut/lx-music-mobile](https://github.com/lyswhut/lx-music-mobile) 的修改版，主要适配**小米背屏**上的音乐卡片与歌词显示。

## ✨ 修改内容

- **包名调整**：`applicationId` 改为 `com.xiaomi.music`
- **背屏音乐卡片**：使用背屏可识别的包名，让系统将其识别为音乐应用
- **背屏歌词**：在 MediaMetadata 中同时写入 `LYRIC` 与 `DISPLAY_DESCRIPTION`，兼容背屏的歌词读取逻辑
- **补丁脚本**：`dependencies-patch.js` 在依赖安装后自动修补 `react-native-track-player` 的元数据写入逻辑

## 🤝 欢迎参与

- 发现 Bug 或背屏适配问题？欢迎开 Issue
- 有更好的适配思路或代码改进？欢迎直接提 PR
- 适配其他机型/系统的经验也欢迎分享

本项目遵循原仓库的 **Apache License 2.0**，保留原作者署名与相关声明。

##未来计划

-重构界面风格
