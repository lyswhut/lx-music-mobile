<h1 align="center">LX Music Mobile · 小米背屏版</h1>

<p align="center">
  <a href="https://github.com/sifansuda/lx-music-mobile-Back-Display/releases"><img src="https://img.shields.io/badge/release-v1.9.4-blue" alt="release"></a>
  <a href="https://github.com/sifansuda/lx-music-mobile-Back-Display/actions/workflows/release.yml"><img src="https://github.com/sifansuda/lx-music-mobile-Back-Display/actions/workflows/release.yml/badge.svg" alt="Build"></a>
  <a href="https://github.com/sifansuda/lx-music-mobile-Back-Display/issues"><img src="https://img.shields.io/github/issues/sifansuda/lx-music-mobile-Back-Display?color=orange" alt="issues"></a>
  <a href="https://github.com/sifansuda/lx-music-mobile-Back-Display/pulls"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen" alt="PRs"></a>
</p>

基于 [lyswhut/lx-music-mobile](https://github.com/lyswhut/lx-music-mobile) 的修改版，主要适配**小米背屏**上的音乐卡片与歌词显示。

## ✨ 修改内容
<p align="center">
  🙏 感谢 <a href="https://github.com/ling-yuan">@ling-yuan</a> 提供的代码思路
</p>
- **包名调整**：`applicationId` 改为 `com.xiaomi.music`，使背屏将其识别为音乐应用
- **背屏音乐卡片**：包名进入背屏音乐应用白名单后，系统通过 `MediaSession` 读取播放信息
- **背屏歌词**：在 `MediaMetadata` 中写入 `android.media.metadata.LYRIC`，并填充 `DISPLAY_DESCRIPTION`（背屏优先读取该键，为空时才回退 `LYRIC`）
- **补丁脚本**：`dependencies-patch.js` 在 `npm install` 后自动修补 `react-native-track-player` 的 `TrackMetadata.java` 与 `MetadataManager.java`

> [!CAUTION]
>包名和签名与原版不同，安装前请先卸载原版 LX Music，无法覆盖安装。

> [!WARNING]
> 背屏的沉浸歌词仅适配**RELEASE-1.0.2612101509**版本

> [!TIP]
> 背屏音乐卡片显示适配全版本

> [!NOTE]
> 其余内容目前均与原版相同，非小米17/18 pro/pro max手机也能正常使用
## 🤝 欢迎参与

- 发现 Bug 或背屏适配问题？欢迎开 Issue
- 有更好的适配思路或代码改进？欢迎直接提 PR
- 适配其他机型/系统的经验也欢迎分享

本项目遵循原仓库的 **Apache License 2.0**，保留原作者署名与相关声明。

## 未来计划

-重构界面风格

