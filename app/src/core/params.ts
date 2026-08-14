import { button } from 'leva'
import type { ParamDef } from './types'

/**
 * 把 ParamDef schema 转成 Leva schema。
 * button 类型通过 onButton 回调把事件传回 Demo 容器。
 */
export function toLevaSchema(
  params: Record<string, ParamDef>,
  onButton?: (key: string) => void,
) {
  const schema: Record<string, unknown> = {}
  for (const [key, def] of Object.entries(params)) {
    switch (def.type) {
      case 'number':
        schema[key] = { value: def.default, min: def.min, max: def.max, step: def.step, label: def.label ?? key }
        break
      case 'color':
        schema[key] = { value: def.default, label: def.label ?? key }
        break
      case 'boolean':
        schema[key] = { value: def.default, label: def.label ?? key }
        break
      case 'select':
        schema[key] = { value: def.default, options: def.options, label: def.label ?? key }
        break
      case 'button':
        // leva button 以 key 作为显示文本，直接用中文 label 作为 key
        schema[def.label] = button(() => onButton?.(key))
        break
    }
  }
  return schema
}
