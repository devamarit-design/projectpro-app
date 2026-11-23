import type { Expense } from "@/context/project-context"

export type RecurringFrequency = "weekly" | "monthly" | "yearly"

export interface DueRecurringEntry {
    deterministicId: string
    template: Expense
    periodKey: string
    dueDate: string
}

function pad2(n: number): string {
    return String(n).padStart(2, "0")
}

/** Last day of month (month is 1-12) */
function daysInMonth(year: number, month: number): number {
    return new Date(year, month, 0).getDate()
}

function formatYMD(year: number, month: number, day: number): string {
    const clampedDay = Math.min(Math.max(1, day), daysInMonth(year, month))
    return `${year}-${pad2(month)}-${pad2(clampedDay)}`
}

function addDaysYMD(ymd: string, days: number): string {
    const [y, m, d] = ymd.split("-").map(Number)
    const dt = new Date(y, m - 1, d + days)
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`
}

/**
 * Returns the next scheduled date (YYYY-MM-DD) after `baseDate` for previewing in UI.
 */
export function getNextRecurringDate(
    baseDate: string,
    frequency: RecurringFrequency,
    recurringDay?: number
): string {
    const parts = (baseDate || "").split("-").map(Number)
    if (parts.length !== 3 || parts.some(isNaN)) {
        const now = new Date()
        return formatYMD(now.getFullYear(), now.getMonth() + 2, now.getDate())
    }
    const [year, month, day] = parts

    if (frequency === "weekly") {
        return addDaysYMD(baseDate, 7)
    }

    const targetDay = recurringDay || day

    if (frequency === "yearly") {
        return formatYMD(year + 1, month, targetDay)
    }

    const nextMonth = month === 12 ? 1 : month + 1
    const nextYear = month === 12 ? year + 1 : year
    return formatYMD(nextYear, nextMonth, targetDay)
}

/**
 * Computes all due recurring expense entries up to `todayISO` PLUS 1 upcoming period in advance
 * so users can see and estimate the next scheduled expense ahead of time.
 * Uses deterministic IDs (`rec_${template.id}_${periodKey}`) so concurrent clients never create duplicates.
 */
export function getDueRecurringEntries(
    expenses: Expense[],
    todayISO?: string
): DueRecurringEntry[] {
    const today = todayISO || new Date().toISOString().split("T")[0]
    const [todayY, todayM] = today.split("-").map(Number)
    if (!todayY || !todayM) return []

    const existingIds = new Set(expenses.map(e => e.id))
    const existingSourcePeriods = new Set(
        expenses
            .filter(e => e.recurringSourceId && e.recurringPeriodKey)
            .map(e => `${e.recurringSourceId}__${e.recurringPeriodKey}`)
    )

    const due: DueRecurringEntry[] = []

    const templates = expenses.filter(
        e =>
            e.isRecurring === true &&
            e.recurringActive !== false &&
            !e.recurringSourceId &&
            !e.isDeleted &&
            !e.isArchived &&
            Boolean(e.date)
    )

    for (const tpl of templates) {
        const freq: RecurringFrequency = tpl.recurringFrequency || "monthly"
        const anchorDate = tpl.recurringAnchorDate || tpl.date
        const parts = anchorDate.split("-").map(Number)
        if (parts.length !== 3 || parts.some(isNaN)) continue
        const [startY, startM, startD] = parts
        const targetDay = tpl.recurringDay || startD
        const endDate = tpl.recurringEndDate || ""

        if (freq === "weekly") {
            let curDate = addDaysYMD(anchorDate, 7)
            for (let step = 0; step < 24; step++) {
                if (endDate && curDate > endDate) break

                const periodKey = curDate
                const deterministicId = `rec_${tpl.id}_${periodKey}`

                if (!existingIds.has(deterministicId) && !existingSourcePeriods.has(`${tpl.id}__${periodKey}`)) {
                    due.push({
                        deterministicId,
                        template: tpl,
                        periodKey,
                        dueDate: curDate
                    })
                }

                // Pre-generate 1 upcoming period in advance, then stop
                if (curDate > today) break
                curDate = addDaysYMD(curDate, 7)
            }
            continue
        }

        // Monthly / Yearly: step forward from the period AFTER the template's own date
        let curY = freq === "yearly" ? startY + 1 : (startM === 12 ? startY + 1 : startY)
        let curM = freq === "yearly" ? startM : (startM === 12 ? 1 : startM + 1)

        for (let step = 0; step < 18; step++) {
            const dueDate = formatYMD(curY, curM, targetDay)
            if (endDate && dueDate > endDate) break

            const periodKey = freq === "yearly" ? `${curY}` : `${curY}-${pad2(curM)}`
            const deterministicId = `rec_${tpl.id}_${periodKey}`

            if (!existingIds.has(deterministicId) && !existingSourcePeriods.has(`${tpl.id}__${periodKey}`)) {
                due.push({
                    deterministicId,
                    template: tpl,
                    periodKey,
                    dueDate
                })
            }

            // Pre-generate 1 upcoming period in advance, then stop
            if (dueDate > today) break

            if (freq === "yearly") {
                curY += 1
            } else {
                if (curM === 12) {
                    curM = 1
                    curY += 1
                } else {
                    curM += 1
                }
            }
        }
    }

    return due
}
