import { describe, expect, it } from 'vitest'
import { auditMrcapUi, formatMrcapGateViolations } from 'mrcap-ui/gate'

describe('mrcap-ui AST 门禁', () => {
  it('静态工具源码通过全部 18 条 UI 门禁', () => {
    const violations = auditMrcapUi({ srcDir: 'src', cssPath: 'src/index.css' })
    expect(formatMrcapGateViolations(violations)).toBe('')
  })
})
