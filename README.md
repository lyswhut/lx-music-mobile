<p align="center">
  <img src="android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png" width="88" alt="云商音乐图标">
</p>

<h1 align="center">YunTone · 云商音乐</h1>

<p align="center">发现新歌，整理歌单，回听那些差点忘掉的收藏。</p>

<p align="center">
  <a href="#界面演示">界面演示</a> ·
  <a href="#开始使用">开始使用</a> ·
  <a href="#构建与安装">构建与安装</a> ·
  <a href="#项目协议">项目协议</a>
</p>

**YunTone 改自 [LX Music 移动版（洛雪音乐）](https://github.com/lyswhut/lx-music-mobile)**，在其基础上重新设计了首页、资料库和播放页，并增加了 iOS 适配。项目独立维护，感谢 LX Music 作者及社区贡献者。

> 登录后会加载账号音源，退出后清除。也可以手动导入有权使用的音源。仓库和安装包不含音源脚本和上游密钥。

## 界面演示

<p align="center">
  <img src="doc/images/yuntone-daily.gif" width="42%" alt="从首页进入每日推荐，查看曲目和歌曲菜单">
  &nbsp;&nbsp;
  <img src="doc/images/yuntone-player.gif" width="42%" alt="从播放页查看可用音质，在封面与逐行歌词之间切换">
</p>

<p align="center"><sub>Android 实录 · 左侧为每日推荐与歌曲菜单，右侧为音质与歌词。可用音质取决于曲目和播放来源。</sub></p>

## 可以做什么

| 页面 | 常用操作 |
| --- | --- |
| 首页 | 看每日推荐、最近播放和新歌，按自己的习惯调整栏目顺序。 |
| 排行榜与搜索 | 按榜单找歌，搜索歌曲、歌手、专辑和歌单。 |
| 资料库 | 导入网易云音乐或 QQ 音乐歌单，整理收藏、已下载歌曲和最近播放记录。 |
| 智能歌单 | 根据本机听歌记录找回久未播放的收藏，查看常听却没收藏的歌曲。 |
| 播放页 | 切换封面与歌词，调整歌词时间，选取歌词生成分享海报。 |

## 开始使用

进入 **资料库 → 设置 → 数据同步** 登录，登录有效期为 30 天。首次登录的账号接收本机已有资料。切换账号或退出后，应用会重新加载对应的本机资料库。管理员可在同一页管理普通账号。

同步默认关闭。开启后会合并两端歌单，首次同步采用云端设置，随后自动同步各自的变更。关闭后仅保留本机修改，已上传的数据仍留在云端。音源脚本、个人密钥、本地音乐文件及离线下载不随资料库同步。

Android 开发版从 1.9.6 起会在启动时检查更新。有新版时可在公告里点 **下载更新**，也可到 **设置 → 软件更新 → 检查更新** 手动查看。首次安装可能要允许云商音乐安装应用，然后回到公告点 **安装**。

### 手动导入音源

1. 打开 **资料库**，点右上角设置按钮，进入 **音源管理**。
2. 选择 **自定义源管理 → 导入**，从本地导入自己信任的 `.js` 脚本，或使用自己的在线地址。
3. 返回音源管理，选中刚导入的项目。看到 **初始化成功** 后再尝试播放。

导入歌单只会读取曲目信息。第三方脚本能发起网络请求，请先核对来源和权限，不要把脚本、访问密钥或个人配置提交到仓库。

首页天气开启自动定位时，会通过 ipwho.is 或 GeoJS 根据网络出口 IP 估算城市，再向 Open-Meteo 请求天气。

## 构建与安装

### iOS · 实验性支持

最低系统版本为 iOS 14。桌面歌词、状态栏歌词和均衡器等 Android 专属功能在 iOS 上不可用。

1. 在自己的仓库启用 GitHub Actions，打开 [iOS IPA 工作流](https://github.com/fantarunning/yuntone/actions/workflows/ios-build.yml)，选择 **Run workflow**。使用 GitHub 托管环境时选 `macos-15`。
2. 构建成功后，登录 GitHub，在该次运行的 **Artifacts** 中下载 `yuntone-unsigned.ipa`。
3. 这是面向真机的未签名 Release 包，安装到 iPhone 前需自行签名。Apple 账号和签名证书无需上传到仓库。

<details>
<summary>在 Mac 上用 Xcode 调试</summary>

准备 Node.js 20、Xcode 16.2 和 CocoaPods。在仓库根目录运行

```sh
npm ci
(cd ios && pod install)
open ios/LxMusicMobile.xcworkspace
```

选择 `LxMusicMobile` scheme。调试真机时，在 Signing & Capabilities 选择自己的开发团队，并配置可用的 Bundle Identifier。Debug 模式需在项目根目录运行 `npm start`。

</details>

### Android

开发环境使用 Node.js 20、JDK 17、Android SDK Platform 36、Build Tools 35.0.0 和 NDK 26.1.10909125。配置好 `JAVA_HOME`、`ANDROID_HOME` 后，在项目根目录安装依赖并启动 Metro。

```sh
npm ci
npm start
```

连接测试设备或启动模拟器，在另一个终端执行以下命令。示例使用仓库自带的调试证书，仅供本地调试。

```sh
cd android
./gradlew :app:installDebug -PMYAPP_UPLOAD_STORE_FILE=debug.keystore -PMYAPP_UPLOAD_STORE_PASSWORD=android -PMYAPP_UPLOAD_KEY_ALIAS=androiddebugkey -PMYAPP_UPLOAD_KEY_PASSWORD=android
```

Windows PowerShell 下将 `./gradlew` 换成 `.\gradlew.bat`。发布时请使用自己的签名文件，在本地 `android/keystore.properties` 配置 `storeFile`、`storePassword`、`keyAlias`、`keyPassword`，再执行 `:app:assembleRelease`。APK 输出到 `android/app/build/outputs/apk/release/`。

Android 开发版发新包时，同时递增 `package.json` 的 `version` 和 `versionCode`，沿用原签名。先在更新站点的 `/yuntone/` 路径发布各架构的 `yuntone-v<版本>-<ABI>.apk`，再将版本号、公告和每个 APK 的小写 SHA-256 写入 [publish/android.json](publish/android.json)，发布到同一路径。客户端会校验下载文件后再调起系统安装。

## 来源与许可

- 上游项目为 [lyswhut/lx-music-mobile](https://github.com/lyswhut/lx-music-mobile)，本仓库保留原提交历史、[LICENSE](LICENSE) 和下方原项目协议。
- 界面所用第三方资源的许可见 [AndroidLiquidGlass 与 Material Icons](android/app/src/main/assets/licenses/)。
- 请尊重音乐版权，支持正版。

## 项目协议

本项目基于 [Apache License 2.0](https://github.com/lyswhut/lx-music-mobile/blob/master/LICENSE) 许可证发行，以下协议是对于 Apache License 2.0 的补充，如有冲突，以以下协议为准。

---

*词语约定：本协议中的“本项目”指 LX Music（洛雪音乐）移动版项目；“使用者”指签署本协议的使用者；“官方音乐平台”指对本项目内置的包括酷我、酷狗、咪咕等音乐源的官方平台统称；“版权数据”指包括但不限于图像、音频、名字等在内的他人拥有所属版权的数据。*

### 一、数据来源

1.1 本项目的各官方平台在线数据来源原理是从其公开服务器中拉取数据（与未登录状态在官方平台 APP 获取的数据相同），经过对数据简单地筛选与合并后进行展示，因此本项目不对数据的合法性、准确性负责。

1.2 本项目本身没有获取某个音频数据的能力，本项目使用的在线音频数据来源来自软件设置内“自定义源”设置所选择的“源”返回的在线链接。例如播放某首歌，本项目所做的只是将希望播放的歌曲名、艺术家等信息传递给“源”，若“源”返回了一个链接，则本项目将认为这就是该歌曲的音频数据而进行使用，至于这是不是正确的音频数据本项目无法校验其准确性，所以使用本项目的过程中可能会出现希望播放的音频与实际播放的音频不对应或者无法播放的问题。

1.3 本项目的非官方平台数据（例如“我的列表”内列表）来自使用者本地系统或者使用者连接的同步服务，本项目不对这些数据的合法性、准确性负责。

### 二、版权数据

2.1 使用本项目的过程中可能会产生版权数据。对于这些版权数据，本项目不拥有它们的所有权。为了避免侵权，使用者务必在 **24 小时内** 清除使用本项目的过程中所产生的版权数据。

### 三、音乐平台别名

3.1 本项目内的官方音乐平台别名为本项目内对官方音乐平台的一个称呼，不包含恶意。如果官方音乐平台觉得不妥，可联系本项目更改或移除。

### 四、资源使用

4.1 本项目内使用的部分包括但不限于字体、图片等资源来源于互联网。如果出现侵权可联系本项目移除。

### 五、免责声明

5.1 由于使用本项目产生的包括由于本协议或由于使用或无法使用本项目而引起的任何性质的任何直接、间接、特殊、偶然或结果性损害（包括但不限于因商誉损失、停工、计算机故障或故障引起的损害赔偿，或任何及所有其他商业损害或损失）由使用者负责。

### 六、使用限制

6.1 本项目完全免费，且开源发布于 GitHub 面向全世界人用作对技术的学习交流。本项目不对项目内的技术可能存在违反当地法律法规的行为作保证。

6.2 **禁止在违反当地法律法规的情况下使用本项目。** 对于使用者在明知或不知当地法律法规不允许的情况下使用本项目所造成的任何违法违规行为由使用者承担，本项目不承担由此造成的任何直接、间接、特殊、偶然或结果性责任。

### 七、版权保护

7.1 音乐平台不易，请尊重版权，支持正版。

### 八、非商业性质

8.1 本项目仅用于对技术可行性的探索及研究，不接受任何商业（包括但不限于广告等）合作及捐赠。

### 九、接受协议

9.1 若你使用了本项目，即代表你接受本协议。

---

若对此有疑问请 mail to: lyswhut+qq.com (请将 `+` 替换成 `@`)
