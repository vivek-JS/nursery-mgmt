import React from "react"
import WhatsAppPendingLagwadDialog from "pages/private/plantPipeline/dialogs/WhatsAppPendingLagwadDialog"
import WhatsAppPendingSowingDialog from "pages/private/Sowing/components/WhatsAppPendingSowingDialog"
import { useIsOfficeAdmin, useIsSuperAdmin } from "utils/roleUtils"

/**
 * Global gate: WhatsApp sowing + lagwad approval popups sit above the whole ERP
 * for Office Admin / Super Admin so pending slips must be handled before other work.
 */
export default function WhatsAppPendingApprovalsGate() {
  const canApprove = useIsSuperAdmin() || useIsOfficeAdmin()
  if (!canApprove) return null

  return (
    <>
      <WhatsAppPendingSowingDialog canSow={canApprove} />
      <WhatsAppPendingLagwadDialog />
    </>
  )
}
