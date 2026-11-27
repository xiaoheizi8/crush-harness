/**
 * Virtual root of the worker host's in-memory filesystem. Kept
 * in one module so the process shim, the path/os shims, and the VFS image
 * collector cannot drift apart.
 */

/** Virtual filesystem root; `process.cwd()` and every absolute path start here. */
export const CRUSH_ROOT = '/dsh'

/** `$CRUSH_HOME`: durable-state directory inside the image. */
export const CRUSH_HOME = `${CRUSH_ROOT}/home`

/** Flat, symlink-free package tree resolved by the worker module loader. */
export const CRUSH_NODE_MODULES = `${CRUSH_ROOT}/node_modules`

/** Image configuration directory: the VFS manifest and the shipped agent presets. */
export const CRUSH_CONFIG = `${CRUSH_ROOT}/config`

/** Default (empty) workspace directory. */
export const CRUSH_WORKSPACE = `${CRUSH_ROOT}/workspace`

/** Temporary directory reported by `os.tmpdir()`. */
export const CRUSH_TMP = `${CRUSH_ROOT}/tmp`
