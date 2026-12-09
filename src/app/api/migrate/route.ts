import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/firebase-admin"
import { authErrorResponse, requireSystemAdmin } from "@/lib/api-auth"

// Collections to migrate
const COLLECTIONS = [
    "projects",
    "expenses",
    "workers",
    "vendors",
    "customers",
    "incomes",
    "contracts",
    "tasks",
    "files",
    "notifications"
]

export async function POST(request: NextRequest) {
    try {
        await requireSystemAdmin(request)
    } catch (error) {
        return authErrorResponse(error) ?? NextResponse.json({ error: "Authentication failed" }, { status: 500 })
    }

    const results: Array<{
        collection: string
        total: number
        migrated: number
        skipped: number
        errors: string[]
    }> = []

    for (const colName of COLLECTIONS) {
        const result = {
            collection: colName,
            total: 0,
            migrated: 0,
            skipped: 0,
            errors: [] as string[]
        }

        try {
            const snapshot = await db.collection(colName).get()
            result.total = snapshot.docs.length

            let batch = db.batch()
            let batchCount = 0

            for (const docSnap of snapshot.docs) {
                const data = docSnap.data()

                // Skip if already has orgId or no teamId
                if (data.orgId || !data.teamId) {
                    result.skipped++
                    continue
                }

                // Migrate: copy teamId to orgId
                batch.update(docSnap.ref, { orgId: data.teamId })
                result.migrated++
                batchCount++

                // Commit in batches of 500
                if (batchCount >= 500) {
                    await batch.commit()
                    batch = db.batch()
                    batchCount = 0
                }
            }

            // Commit remaining
            if (batchCount > 0) {
                await batch.commit()
            }
        } catch (error) {
            console.error(`Migration error in ${colName}:`, error)
            result.errors.push("Failed to migrate collection")
        }

        results.push(result)
    }

    return NextResponse.json({
        success: true,
        message: "Migration completed",
        results
    })
}
