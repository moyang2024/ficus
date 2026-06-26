import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 10000,
    // 测试文件串行执行:static/profile 两个文件共享磁盘上的 data/avatars,
    // 并行 fork 下互相 rmSync 会竞态;串行彻底消除
    poolOptions: { forks: { singleFork: true } },
  },
})
