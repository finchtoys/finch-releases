# 更新记录

## 0.1.8

### 修复

- 修复安装后连不上邮箱、OAuth 授权页起不来并直接报 `Connection closed` 的问题（issue #125）。本扩展一直把 MCP SDK 当运行时依赖使用，但构建只做 TypeScript 编译、不做打包，发布包里又不含 `node_modules`，而小程序安装器不会执行 `npm install`，所以产物里对 SDK 的引用在用户机器上永远解析不到。现在构建改用打包方式把 SDK 内联进产物，产物不再依赖任何随包分发的第三方模块。

### 验证

- 把构建产物拷到不含 `node_modules` 的目录单独运行：MCP 适配器可正常完成 `initialize` 握手，扩展入口可正常加载并导出 `activate` / `deactivate`。类型检查与构建通过。
