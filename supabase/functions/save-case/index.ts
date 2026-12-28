import { ApiError, handler } from '../_shared/handler.ts'

// Creates a draft, or replaces a whole draft: case details and every deduction.
export default handler(async (b, call, ctx) => {
  // A missing list must not be read as "delete every deduction".
  if (!Array.isArray(b.deductions)) {
    throw new ApiError('invalid_input', 'Send the full list of deductions.')
  }
  const case_id = await call('save_case', {
    p_actor: ctx.userClaims.id,
    p_actor_email: ctx.userClaims.email ?? null,
    p_case_id: b.case_id ?? null,
    p_case: b.case ?? {},
    p_deductions: b.deductions,
  })
  return { case_id }
})
