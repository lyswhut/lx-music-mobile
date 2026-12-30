// 修补依赖源码以使构建的依赖恢复正常工作

const fs = require('node:fs')
const path = require('node:path')

const rootPath = path.join(__dirname, './')

const trackPlayerDir = path.join(rootPath, 'node_modules/react-native-track-player/android/src/main/java/com/guichaguri/trackplayer/service')

const patchs = [
  // 将歌词写入小米背屏可识别的 MediaMetadata 键（背屏读取 DISPLAY_DESCRIPTION，回退 LYRIC）
  [
    path.join(trackPlayerDir, 'models/TrackMetadata.java'),
    `        if (lyric != null) {
            builder.putString("android.media.metadata.LYRICS", lyric);
        }`,
    `        if (lyric != null) {
            builder.putString("android.media.metadata.LYRIC", lyric);
            builder.putString("android.media.metadata.DISPLAY_DESCRIPTION", lyric);
        }`,
  ],
  [
    path.join(trackPlayerDir, 'metadata/MetadataManager.java'),
    `      if (data.containsKey("lyric")) {
        prevMetadata.putString("android.media.metadata.LYRICS", data.getString("lyric"));
      }`,
    `      if (data.containsKey("lyric")) {
        String lyric = data.getString("lyric");
        prevMetadata.putString("android.media.metadata.LYRIC", lyric);
        prevMetadata.putString("android.media.metadata.DISPLAY_DESCRIPTION", lyric);
      }`,
  ],
]

;(async() => {
  let failed = false
  for (const [filePath, fromStr, toStr] of patchs) {
    console.log(`Patching ${filePath.replace(rootPath, '')}`)
    try {
      const file = (await fs.promises.readFile(filePath)).toString()
      if (file.includes(toStr)) {
        console.log('  Already patched, skip.')
        continue
      }
      if (!file.includes(fromStr)) {
        throw new Error('Patch target not found')
      }
      await fs.promises.writeFile(filePath, file.replace(fromStr, toStr))
    } catch (err) {
      failed = true
      console.error(`Patch ${filePath.replace(rootPath, '')} failed: ${err.message}`)
    }
  }
  if (failed) {
    console.error('\nDependencies patch failed.\n')
    process.exitCode = 1
    return
  }
  console.log('\nDependencies patch finished.\n')
})()
