/**
 * 外置远端地址（仓库提交版恒为空串）。
 *
 * 真实地址由构建脚本（scripts/build-release-apk.sh）在打包前覆写本文件注入，
 * 打包结束（含失败）由脚本 trap 恢复为空默认，保证仓库源码里不残留第三方站点地址。
 * 消费方遇空串一律按「未配置」处理：听书接口直接抛错落错误态，默认音源自动安装跳过。
 */
/** 听书站点接口基址（core/audiobook/api.ts 的 fetchJson 拼在它后面） */
export const AUDIOBOOK_API_BASE = ''
/** 默认集成音源脚本地址（config/constant 的 DEFAULT_USER_API_URL 取它） */
export const DEFAULT_SOURCE_SCRIPT_URL = ''
