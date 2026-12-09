import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/firebase-admin"
import { authErrorResponse, requireSystemAdmin } from "@/lib/api-auth"

export async function POST(request: NextRequest) {
    try {
        await requireSystemAdmin(request)
    } catch (error) {
        return authErrorResponse(error) ?? NextResponse.json({ error: "Authentication failed" }, { status: 500 })
    }

    const result = {
        total: 0,
        migrated: 0,
        skipped: 0,
        errors: [] as string[]
    }

    try {
        const snapshot = await db.collection("users").get()
        result.total = snapshot.docs.length

        let batch = db.batch()
        let batchCount = 0

        for (const docSnap of snapshot.docs) {
            const data = docSnap.data()

            // Condition: Has teamIds AND (no orgIds OR orgIds is empty)
            const hasTeamIds = Array.isArray(data.teamIds) && data.teamIds.length > 0
            const hasOrgIds = Array.isArray(data.orgIds) && data.orgIds.length > 0

            if (hasTeamIds && !hasOrgIds) {
                batch.update(docSnap.ref, { orgId: null, orgIds: data.teamIds })
                result.migrated++
                batchCount++

                if (batchCount >= 500) {
                    await batch.commit()
                    batch = db.batch()
                    batchCount = 0
                }
            } else {
                result.skipped++
            }
        }

        if (batchCount > 0) {
            await batch.commit()
        }
    } catch (error) {
        console.error("User migration error:", error)
        result.errors.push("Failed to migrate users")
    }

    return NextResponse.json({
        success: true,
        message: "User migration completed",
        result
    })
}
