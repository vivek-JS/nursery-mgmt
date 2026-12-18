import React from "react"
import { useLocation } from "react-router-dom"
import WhatsAppPendingLagwadDialog from "pages/private/plantPipeline/dialogs/WhatsAppPendingLagwadDialog"
import WhatsAppPendingSowingDialog from "pages/private/Sowing/components/WhatsAppPendingSowingDialog"
import WhatsAppPendingPrimaryDialog from "components/WhatsAppPendingPrimaryDialog"
import { useIsOfficeAdmin, useIsSuperAdmin } from "utils/roleUtils"

function isPrimaryTab(pathname) {
  return pathname === "/u/primary-lagwad" || pathname === "/u/primary-mobile"
}

/**
 * Global gate: WhatsApp sowing approval sits above the ERP for Office Admin and Super Admin.
 * Lagwad approval blocks Office Admin only — Super Admin is not interrupted.
 * Primary accept opens only on the Primary lagwad and Primary ops screens.
 */
export default function WhatsAppPendingApprovalsGate() {
  const isSuperAdmin = useIsSuperAdmin()
  const isOfficeAdmin = useIsOfficeAdmin()
  const { pathname } = useLocation()
  const canApprove = isSuperAdmin || isOfficeAdmin
  if (!canApprove) return null

  return (
    <>
      <WhatsAppPendingSowingDialog canSow={canApprove} />
      {isPrimaryTab(pathname) ? <WhatsAppPendingPrimaryDialog canApprove={canApprove} /> : null}
      {isOfficeAdmin && !isSuperAdmin ? <WhatsAppPendingLagwadDialog /> : null}
    </>
  )
}
