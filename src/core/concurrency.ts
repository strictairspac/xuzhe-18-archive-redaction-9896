import type { State } from './types'

export const CONFLICT = '另一窗口已提交新版本，请刷新取用同一版页序与正文后再提交。'

/**
 * 乐观并发守卫：提交携带读取时的 baseRevision，若当前状态已被其他窗口推进，
 * 拒绝陈旧提交，保证改页与预演不会基于过期的页序和正文落盘。
 * 纯函数，便于在无 DOM 环境下直接验证。
 */
export function assertCurrentRevision(baseRevision: number, currentRevision: number): string {
  return baseRevision === currentRevision ? '' : CONFLICT
}

/** 推进到下一全局版本。 */
export function nextRevision(state: Pick<State, 'revision'>): number {
  return state.revision + 1
}
