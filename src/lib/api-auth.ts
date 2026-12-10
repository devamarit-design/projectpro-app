import "server-only"

import type { DecodedIdToken } from "firebase-admin/auth"
import { adminAuth, db, firebaseProjectId, hasAdminCredentials } from "@/lib/firebase-admin"

export type OrganizationRole = "Owner" | "Admin" | "Manager" | "Accountant" | "Staff" | "Guest"

export class ApiAuthError extends Error {
    constructor(message: string, public readonly status: 401 | 403 | 503 = 401) {
        super(message)
    }
}

export function decodeFirestoreValue(value: Record<string, any> | undefined): any {
    if (!value || typeof value !== "object") return undefined
    if ("stringValue" in value) return value.stringValue
    if ("integerValue" in value) return Number(value.integerValue)
    if ("doubleValue" in value) return Number(value.doubleValue)
    if ("booleanValue" in value) return Boolean(value.booleanValue)
    if ("nullValue" in value) return null
    if ("timestampValue" in value) return value.timestampValue
    if ("arrayValue" in value) {
        const values = value.arrayValue?.values
        return Array.isArray(values) ? values.map((v: any) => decodeFirestoreValue(v)) : []
    }
    if ("mapValue" in value) {
        return decodeFirestoreFields(value.mapValue?.fields)
    }
    return undefined
}

export function decodeFirestoreFields(fields: Record<string, any> | undefined): Record<string, any> {
    const result: Record<string, any> = {}
    if (!fields || typeof fields !== "object") return result
    for (const [k, v] of Object.entries(fields)) {
        result[k] = decodeFirestoreValue(v)
    }
    return result
}

async function fetchFirestoreDocWithUserToken(docPath: string, token: string): Promise<Record<string, any> | null> {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseProjectId}/databases/(default)/documents/${docPath}`
    const res = await fetch(url, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(8000),
    })

    if (res.status === 404) return null
    if (res.status === 401) {
        throw new ApiAuthError("Invalid or expired authentication token", 401)
    }
    if (res.status === 403) {
        throw new ApiAuthError("Organization membership required", 403)
    }
    if (!res.ok) {
        throw new Error(`Firestore REST lookup failed: HTTP ${res.status}`)
    }

    const json = await res.json()
    return decodeFirestoreFields(json?.fields)
}

function getBearerToken(request: Request): string {
    const authorization = request.headers.get("authorization")
    if (!authorization?.startsWith("Bearer ")) {
        throw new ApiAuthError("Authentication required")
    }

    const token = authorization.slice("Bearer ".length).trim()
    if (!token) throw new ApiAuthError("Authentication required")
    return token
}

export async function requireAuthenticatedUser(request: Request): Promise<DecodedIdToken> {
    const token = getBearerToken(request)
    try {
        return await adminAuth.verifyIdToken(token)
    } catch (error) {
        if (error instanceof ApiAuthError) throw error
        throw new ApiAuthError("Invalid or expired authentication token", 401)
    }
}

export async function requireSystemAdmin(request: Request): Promise<DecodedIdToken> {
    const user = await requireAuthenticatedUser(request)
    if (user.admin !== true) {
        throw new ApiAuthError("System administrator access required", 403)
    }
    return user
}

async function readDocSafely(docPath: string, token: string): Promise<Record<string, any> | null> {
    if (hasAdminCredentials) {
        try {
            const snap = await db.doc(docPath).get()
            return snap.exists ? (snap.data() ?? {}) : null
        } catch (adminErr) {
            console.warn(`Admin SDK read failed for ${docPath}, falling back to Firestore REST:`, adminErr)
        }
    }
    return await fetchFirestoreDocWithUserToken(docPath, token)
}

export async function requireOrganizationAccess(
    request: Request,
    orgId: string,
    allowedRoles?: OrganizationRole[],
): Promise<{ user: DecodedIdToken; role: OrganizationRole; memberIds: string[] }> {
    const token = getBearerToken(request)
    const user = await requireAuthenticatedUser(request)
    if (!orgId || typeof orgId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(orgId)) {
        throw new ApiAuthError("Organization ID is required", 403)
    }

    try {
        const org = await readDocSafely(`organizations/${orgId}`, token)
        if (!org) {
            throw new ApiAuthError("Organization not found", 403)
        }

        const members = Array.isArray(org.members) ? org.members : []
        const member = members.find((item: { userId?: string }) => item?.userId === user.uid)
        const memberIds = Array.from(new Set([
            ...(Array.isArray(org.memberIds) ? org.memberIds : []),
            ...members.map((item: { userId?: string }) => item?.userId).filter(Boolean),
        ])) as string[]

        let role: OrganizationRole | undefined = org.ownerId === user.uid ? "Owner" : member?.role

        // Compatibility fallback for older organization documents or users whose orgIds list includes this org.
        if (!role) {
            const userData = await readDocSafely(`users/${user.uid}`, token)
            const inMemberIds = memberIds.includes(user.uid)
            const inUserOrgIds = Array.isArray(userData?.orgIds) && userData.orgIds.includes(orgId)
            const organizations = userData?.organizations
            const legacyOrg = Array.isArray(organizations)
                ? organizations.find((item: { orgId?: string }) => item?.orgId === orgId)
                : undefined

            if (inMemberIds || inUserOrgIds || legacyOrg) {
                role = legacyOrg?.role ?? "Staff"
            }
        }

        if (!role) throw new ApiAuthError("Organization membership required", 403)
        if (allowedRoles && !allowedRoles.includes(role)) {
            throw new ApiAuthError("Insufficient organization permissions", 403)
        }

        return { user, role, memberIds }
    } catch (error) {
        if (error instanceof ApiAuthError) throw error
        console.error("Firestore lookup failed in requireOrganizationAccess:", error)
        throw new ApiAuthError("Unable to verify organization membership", 503)
    }
}

export function authErrorResponse(error: unknown): Response | null {
    if (!(error instanceof ApiAuthError)) return null
    return Response.json({ error: error.message }, { status: error.status })
}
