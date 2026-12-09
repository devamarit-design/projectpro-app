"use client"

import { useState, useEffect } from "react"
import { useProjects, WorkItem } from "@/context/project-context"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { format } from "date-fns"
import { Palette, Calendar, Type, Layers, Box, FileText, Briefcase, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"

interface AddWorkDialogProps {
    isOpen: boolean
    onOpenChange: (open: boolean) => void
    projectId?: string // Optional for global view
    initialData?: WorkItem | null
}

const GANTT_COLORS = [
    { name: 'Blue', value: 'bg-blue-600' },
    { name: 'Emerald', value: 'bg-emerald-600' },
    { name: 'Amber', value: 'bg-amber-600' },
    { name: 'Rose', value: 'bg-rose-600' },
    { name: 'Indigo', value: 'bg-indigo-600' },
    { name: 'Purple', value: 'bg-purple-600' },
    { name: 'Teal', value: 'bg-teal-600' },
    { name: 'Orange', value: 'bg-orange-600' },
]

export function AddWorkDialog({ isOpen, onOpenChange, projectId, initialData }: AddWorkDialogProps) {
    const { projects, addWork, updateWork, deleteWork, works } = useProjects()
    const [loading, setLoading] = useState(false)
    const [selectedProjectId, setSelectedProjectId] = useState<string>(projectId || "")
    const [isCategoryOpen, setIsCategoryOpen] = useState(false)

    // Derive unique categories from existing works
    const uniqueCategories = Array.from(new Set(works.filter(w => w.category).map(w => w.category as string)))
    if (!uniqueCategories.includes("โครงสร้าง")) uniqueCategories.push("โครงสร้าง")
    if (!uniqueCategories.includes("สถาปัตย์")) uniqueCategories.push("สถาปัตย์")
    if (!uniqueCategories.includes("ระบบไฟฟ้า")) uniqueCategories.push("ระบบไฟฟ้า")
    if (!uniqueCategories.includes("ระบบประปา")) uniqueCategories.push("ระบบประปา")

    const [formData, setFormData] = useState({
        title: "",
        category: "โครงสร้าง",
        description: "",
        startDate: format(new Date(), "yyyy-MM-dd"),
        endDate: format(addDays(new Date(), 7), "yyyy-MM-dd"),
        color: "bg-blue-600"
    })

    useEffect(() => {
        console.log(`[AddWorkDialog] Effect: isOpen=${isOpen}, projectId=${projectId}, initialData=${initialData?.id}`)
        if (isOpen) {
            // ... existing code ...
            if (initialData) {
                // Edit Mode
                setSelectedProjectId(initialData.projectId || projectId || "")
                setFormData({
                    title: initialData.title,
                    category: initialData.category || "โครงสร้าง",
                    description: initialData.description || "",
                    startDate: format(new Date(initialData.startDate), "yyyy-MM-dd"),
                    endDate: format(new Date(initialData.endDate), "yyyy-MM-dd"),
                    color: initialData.color || "bg-blue-600"
                })
            } else {
                // Create Mode
                setSelectedProjectId(projectId || (projects[0]?.id || ""))
                setFormData({
                    title: "",
                    category: "โครงสร้าง",
                    description: "",
                    startDate: format(new Date(), "yyyy-MM-dd"),
                    endDate: format(addDays(new Date(), 7), "yyyy-MM-dd"),
                    color: "bg-blue-600"
                })
            }
        }
    }, [isOpen, projectId, initialData]) // Removed 'projects' to prevent reset on re-render

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!selectedProjectId) return
        setLoading(true)
        try {
            const workData = {
                title: formData.title,
                category: formData.category,
                description: formData.description,
                startDate: new Date(formData.startDate).toISOString(),
                endDate: new Date(formData.endDate).toISOString(),
                color: formData.color
            }

            if (initialData) {
                // Update existing work
                await updateWork(selectedProjectId, initialData.id, workData)
            } else {
                // Add new work
                await addWork(selectedProjectId, {
                    ...workData,
                    progress: 0
                })
            }

            onOpenChange(false)
        } catch (error) {
            console.error(error)
        } finally {
            setLoading(false)
        }
    }

    const selectedProjectName = projects.find(p => p.id === selectedProjectId)?.name || "เลือกโปรเจกต์"

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange} confirmBeforeClose>
            {/* Removed overflow-hidden to fix clipping on hover effects */}
            <DialogContent className={cn(
                "sm:max-w-[600px] bg-card text-foreground dark:bg-[#020617] dark:text-white rounded-[32px] p-0 shadow-2xl max-h-[90vh] overflow-y-auto border-2 mx-4",
                formData.color.replace('bg-', 'border-').replace('600', '500') + "/30"
            )}>
                <DialogHeader className="p-6 sm:p-8 pb-5 sm:pb-6 bg-gradient-to-b from-muted/50 dark:from-white/5 to-transparent rounded-t-[32px]">
                    <DialogTitle className="flex items-center gap-4 text-2xl font-bold tracking-tight text-foreground dark:text-white">
                        <div className={cn("p-3 rounded-2xl bg-gradient-to-br shadow-inner transition-colors duration-500", formData.color.replace('bg-', 'from-').replace('600', '500') + " to-slate-900/50")}>
                            <Layers className="w-6 h-6 text-white" />
                        </div>
                        <div className="flex flex-col gap-1">
                            <span className="text-foreground dark:text-white">{initialData ? "แก้ไขแผนงาน" : "เพิ่มแผนงานใหม่"}</span>
                            <span className="text-xs font-normal text-muted-foreground dark:text-white/50">
                                {initialData ? "แก้ไขรายละเอียดและสถานะงาน" : "สร้างตารางงานใหม่สำหรับโครงการ"}
                            </span>
                        </div>
                    </DialogTitle>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="p-6 sm:p-8 pt-0 space-y-6">
                    {/* Project Selection */}
                    {!projectId && !initialData && (
                        <div className="space-y-3">
                            <Label className="text-[11px] font-black uppercase text-muted-foreground tracking-widest pl-1">โปรเจกต์</Label>
                            <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                                <SelectTrigger className="bg-muted/40 dark:bg-white/5 border-border dark:border-white/10 h-14 rounded-2xl focus:ring-primary/20 text-base text-foreground dark:text-white">
                                    <div className="flex items-center gap-3">
                                        <Briefcase className="w-5 h-5 text-indigo-500 dark:text-indigo-400" />
                                        <span className="truncate">{selectedProjectName}</span>
                                    </div>
                                </SelectTrigger>
                                <SelectContent className="bg-popover dark:bg-[#020617] border-border dark:border-white/10 text-popover-foreground dark:text-white rounded-2xl max-h-[300px]">
                                    {projects.map(p => (
                                        <SelectItem key={p.id} value={p.id} className="focus:bg-accent dark:focus:bg-white/10 rounded-xl my-1 h-12 cursor-pointer text-foreground dark:text-white">
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-6">
                        {/* Title */}
                        <div className="col-span-2 space-y-3">
                            <Label className="text-[11px] font-black uppercase text-muted-foreground tracking-widest pl-1">ชื่องาน</Label>
                            <div className="relative group">
                                <Type className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/60 group-focus-within:text-primary transition-colors" />
                                <Input
                                    required
                                    value={formData.title}
                                    onChange={e => setFormData({ ...formData, title: e.target.value })}
                                    className="bg-muted/40 dark:bg-white/5 border-border dark:border-white/10 h-14 rounded-2xl pl-12 focus:ring-primary/20 placeholder:text-muted-foreground/50 text-base"
                                    placeholder="เช่น งานวางเสาเข็ม, งานทาสี..."
                                />
                            </div>
                        </div>

                        {/* Category - Searchable & Creatable */}
                        <div className="col-span-2 sm:col-span-1 space-y-3 relative z-50">
                            <Label className="text-[11px] font-black uppercase text-muted-foreground tracking-widest pl-1">หมวดหมู่</Label>
                            <div className="relative group">
                                <Box className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-emerald-500 dark:text-emerald-400 group-focus-within:text-emerald-400 transition-colors pointer-events-none z-10" />
                                <div className="relative">
                                    <Input
                                        required
                                        value={formData.category}
                                        onChange={e => {
                                            setFormData({ ...formData, category: e.target.value })
                                            setIsCategoryOpen(true)
                                        }}
                                        onFocus={() => setIsCategoryOpen(true)}
                                        onBlur={() => setTimeout(() => setIsCategoryOpen(false), 200)}
                                        className="bg-muted/40 dark:bg-white/5 border-border dark:border-white/10 h-14 rounded-2xl pl-12 focus:ring-emerald-500/20 text-base"
                                        placeholder="ระบุหมวดหมู่งาน..."
                                    />
                                    {isCategoryOpen && (
                                        <div className="absolute top-full left-0 right-0 mt-2 bg-popover dark:bg-[#020617] border border-border dark:border-white/10 rounded-2xl shadow-xl max-h-[200px] overflow-y-auto z-[100] p-2">
                                            {uniqueCategories.filter(c => c.toLowerCase().includes(formData.category.toLowerCase())).length > 0 ? (
                                                uniqueCategories.filter(c => c.toLowerCase().includes(formData.category.toLowerCase())).map((cat) => (
                                                    <div
                                                        key={cat}
                                                        onClick={() => setFormData({ ...formData, category: cat })}
                                                        className="px-4 py-3 hover:bg-accent dark:hover:bg-white/10 rounded-xl cursor-pointer text-sm text-foreground dark:text-white flex items-center gap-2"
                                                    >
                                                        <Box className="w-4 h-4 text-emerald-500/70" />
                                                        {cat}
                                                    </div>
                                                ))
                                            ) : (
                                                <div className="px-4 py-3 text-sm text-muted-foreground text-center">
                                                    พิมพ์เพื่อเพิ่มหมวดหมู่ใหม่
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Theme Color */}
                        <div className="col-span-2 sm:col-span-1 space-y-3">
                            <Label className="text-[11px] font-black uppercase text-muted-foreground tracking-widest pl-1">สีธีม</Label>
                            <div className="flex items-center gap-2 bg-muted/40 dark:bg-white/5 border border-border dark:border-white/10 p-2 rounded-2xl h-14">
                                {GANTT_COLORS.map(c => (
                                    <button
                                        key={c.value}
                                        type="button"
                                        onClick={() => setFormData({ ...formData, color: c.value })}
                                        className={cn(
                                            "flex-1 h-full rounded-xl transition-all duration-300 border-2 flex items-center justify-center relative",
                                            c.value,
                                            formData.color === c.value ? "border-white scale-110 shadow-lg shadow-black/20 z-10" : "border-transparent opacity-40 hover:opacity-100 hover:scale-110"
                                        )}
                                        title={c.name}
                                    >
                                        {formData.color === c.value && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div className="space-y-3">
                            <Label className="text-[11px] font-black uppercase text-muted-foreground tracking-widest pl-1">วันที่เริ่ม</Label>
                            <div className="relative group">
                                <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/60 group-focus-within:text-primary transition-colors" />
                                <Input
                                    type="date"
                                    required
                                    value={formData.startDate}
                                    onChange={e => setFormData({ ...formData, startDate: e.target.value })}
                                    className="bg-muted/40 dark:bg-white/5 border-border dark:border-white/10 h-14 rounded-2xl pl-12 focus:ring-primary/20 text-base"
                                />
                            </div>
                        </div>
                        <div className="space-y-3">
                            <Label className="text-[11px] font-black uppercase text-muted-foreground tracking-widest pl-1">วันที่สิ้นสุด</Label>
                            <div className="relative group">
                                <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/60 group-focus-within:text-primary transition-colors" />
                                <Input
                                    type="date"
                                    required
                                    value={formData.endDate}
                                    onChange={e => setFormData({ ...formData, endDate: e.target.value })}
                                    className="bg-muted/40 dark:bg-white/5 border-border dark:border-white/10 h-14 rounded-2xl pl-12 focus:ring-primary/20 text-base"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Description */}
                    <div className="space-y-3">
                        <Label className="text-[11px] font-black uppercase text-muted-foreground tracking-widest pl-1">รายละเอียดงาน</Label>
                        <div className="relative group">
                            <FileText className="absolute left-4 top-4 w-5 h-5 text-muted-foreground/60 group-focus-within:text-primary transition-colors" />
                            <Textarea
                                value={formData.description}
                                onChange={e => setFormData({ ...formData, description: e.target.value })}
                                className="bg-muted/40 dark:bg-white/5 border-border dark:border-white/10 min-h-[100px] rounded-2xl pl-12 py-4 focus:ring-primary/20 resize-none text-base leading-relaxed placeholder:text-muted-foreground/50"
                                placeholder="ระบุรายละเอียดเพิ่มเติม..."
                            />
                        </div>
                    </div>

                    <div className="pt-6 flex items-center justify-between gap-4 border-t border-border dark:border-white/5 mt-2">
                        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} className="rounded-2xl h-14 px-8 text-muted-foreground hover:text-foreground hover:bg-muted dark:text-white/50 dark:hover:text-white dark:hover:bg-white/5 text-base">
                            ยกเลิก
                        </Button>
                        {initialData && (
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={async () => {
                                    if (confirm("คุณต้องการลบแผนงานนี้ใช่หรือไม่?")) {
                                        setLoading(true)
                                        try {
                                            await deleteWork(selectedProjectId, initialData.id)
                                            onOpenChange(false)
                                        } catch (error) {
                                            console.error(error)
                                        } finally {
                                            setLoading(false)
                                        }
                                    }
                                }}
                                className="rounded-2xl h-14 px-4 text-red-500 hover:text-red-400 hover:bg-red-500/10 text-base"
                            >
                                <Trash2 className="w-5 h-5 mr-2" />
                                ลบ
                            </Button>
                        )}
                        <Button
                            disabled={loading}
                            className={cn(
                                "text-white rounded-2xl h-14 px-8 font-bold text-base uppercase tracking-widest shadow-xl shadow-primary/20 flex-1 hover:brightness-110 transition-all active:scale-[0.98]",
                                formData.color
                            )}
                        >
                            {loading ? "กำลังบันทึก..." : (initialData ? "บันทึกการแก้ไข" : "สร้างแผนงาน")}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    )
}

function addDays(date: Date, days: number) {
    const result = new Date(date)
    result.setDate(result.getDate() + days)
    return result
}
