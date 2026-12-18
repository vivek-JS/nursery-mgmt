import React from "react"
import WhatsAppPendingLagwadDialog from "pages/private/plantPipeline/dialogs/WhatsAppPendingLagwadDialog"
import WhatsAppPendingSowingDialog from "pages/private/Sowing/components/WhatsAppPendingSowingDialog"
import WhatsAppPendingPrimaryDialog from "components/WhatsAppPendingPrimaryDialog"
import { useIsOfficeAdmin, useIsSuperAdmin } from "utils/roleUtils"

/**
 * Global gate: WhatsApp sowing approval sits above the ERP for Office Admin and Super Admin.
 * Lagwad approval blocks Office Admin only — Super Admin is not interrupted.
 */
export default function WhatsAppPendingApprovalsGate() {
  const isSuperAdmin = useIsSuperAdmin()
  const isOfficeAdmin = useIsOfficeAdmin()
  const canApprove = isSuperAdmin || isOfficeAdmin
  if (!canApprove) return null

  return (
    <>
      <WhatsAppPendingSowingDialog canSow={canApprove} />
      <WhatsAppPendingPrimaryDialog canApprove={canApprove} />
      {isOfficeAdmin && !isSuperAdmin ? <WhatsAppPendingLagwadDialog /> : null}
    </>
  )
}
