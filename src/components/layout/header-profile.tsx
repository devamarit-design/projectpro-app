"use client"

import * as React from "react"
import { useProjects } from "@/context/project-context"
import { useTranslation } from "@/lib/i18n-context"
import {
    User,
    LogOut,
    Settings,
    ChevronDown,
    Plus,
    Check,
    Building2,
    Briefcase,
    UserPlus,
    Loader2,
    X
} from "lucide-react"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { useOrganization } from "@/context/organization-context"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { toast } from "sonner"
import Image from "next/image"

import { createPortal } from "react-dom"

export function HeaderProfile() {
    const { currentUser, setCurrentUser, teams, currentTeam, switchTeam, addTeam, logout } = useProjects()
    const { joinOrganizationByCode } = useOrganization()
    const { t } = useTranslation()
    const [isOpen, setIsOpen] = React.useState(false)
    const [isJoining, setIsJoining] = React.useState(false)
    const [isCreatingTeam, setIsCreatingTeam] = React.useState(false)
    const [showCreateTeamModal, setShowCreateTeamModal] = React.useState(false)
    const [newTeamName, setNewTeamName] = React.useState("")
    const [showJoinTeamModal, setShowJoinTeamModal] = React.useState(false)
    const [inviteCode, setInviteCode] = React.useState("")
    const dropdownRef = React.useRef<HTMLDivElement>(null)
    const buttonRef = React.useRef<HTMLButtonElement>(null)
    const [position, setPosition] = React.useState({ top: 0, right: 0 })
    const [hasImageError, setHasImageError] = React.useState(false)
    const [showLogoutConfirm, setShowLogoutConfirm] = React.useState(false)

    // Reset error when avatar changes
    React.useEffect(() => {
        setHasImageError(false)
    }, [currentUser?.avatar])

    // Close dropdown when clicking outside
    React.useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(event.target as Node) &&
                buttonRef.current &&
                !buttonRef.current.contains(event.target as Node)
            ) {
                setIsOpen(false)
            }
        }

        if (isOpen) {
            document.addEventListener("mousedown", handleClickOutside)
        }

        return () => {
            document.removeEventListener("mousedown", handleClickOutside)
        }
    }, [isOpen])

    if (!currentUser) return null

    const handleLogoutConfirm = async () => {
        await logout()
        window.location.href = "/login"
    }

    const handleCreateTeamSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        const trimmed = newTeamName.trim()
        if (!trimmed || isCreatingTeam) return
        setIsCreatingTeam(true)
        try {
            await addTeam(trimmed)
            toast.success(`สร้างทีม "${trimmed}" เรียบร้อยแล้ว`)
            setNewTeamName("")
            setShowCreateTeamModal(false)
        } catch (err: any) {
            console.error("Failed to create team:", err)
            toast.error(err?.message || "สร้างทีมไม่สำเร็จ กรุณาลองใหม่อีกครั้ง")
        } finally {
            setIsCreatingTeam(false)
        }
    }

    const handleJoinTeamSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        const trimmed = inviteCode.trim()
        if (!trimmed || isJoining) return
        setIsJoining(true)
        try {
            const teamName = await joinOrganizationByCode(trimmed)
            toast.success(`เข้าร่วมทีม "${teamName}" สำเร็จ!`)
            setInviteCode("")
            setShowJoinTeamModal(false)
            setTimeout(() => window.location.reload(), 600)
        } catch (err: any) {
            console.error("Failed to join team:", err)
            toast.error(err?.message || "ไม่สามารถเข้าร่วมทีมได้ กรุณาตรวจสอบรหัสและลองใหม่อีกครั้ง")
        } finally {
            setIsJoining(false)
        }
    }

    const toggleDropdown = () => {
        if (!isOpen && buttonRef.current) {
            const rect = buttonRef.current.getBoundingClientRect()
            setPosition({
                top: rect.bottom + 8,
                right: window.innerWidth - rect.right
            })
        }
        setIsOpen(!isOpen)
    }

    const DropdownContent = (
        <div
            ref={dropdownRef}
            style={{
                position: 'fixed',
                top: position.top,
                right: position.right,
                zIndex: 9999
            }}
            className="w-72 bg-popover border border-border rounded-xl shadow-xl py-2 animate-in fade-in zoom-in-95 duration-200"
        >
            {/* User Info Header */}
            <div className="px-4 py-3 border-b border-border bg-muted/20">
                <p className="font-bold text-sm truncate">{currentUser.name}</p>
                <p className="text-xs text-muted-foreground truncate flex items-center gap-2">
                    {currentUser.email}
                    {currentTeam?.role && (
                        <span className="px-1.5 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-bold">
                            {currentTeam.role}
                        </span>
                    )}
                </p>
            </div>

            {/* Team Switcher Section */}
            <div className="py-2">
                <div className="px-4 py-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">My Teams</span>
                    <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                        {teams.length}
                    </span>
                </div>

                <div className="max-h-48 overflow-y-auto custom-scrollbar">
                    {teams.map(team => (
                        <button
                            key={team.id}
                            onClick={() => {
                                switchTeam(team.id)
                                setIsOpen(false)
                            }}
                            className={cn(
                                "w-full px-4 py-2.5 flex items-center gap-3 hover:bg-muted/50 transition-colors text-left group",
                                currentTeam?.id === team.id && "bg-primary/5 border-l-2 border-primary"
                            )}
                        >
                            <div className="relative w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center text-lg shadow-sm group-hover:scale-105 transition-transform overflow-hidden">
                                {team.logo && (team.logo.startsWith('http') || team.logo.startsWith('data:')) ? (
                                    <Image src={team.logo} alt={team.name} fill sizes="32px" className="object-cover" />
                                ) : (
                                    team.logo || "🏢"
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className={cn("text-sm font-medium", currentTeam?.id === team.id && "text-primary")}>
                                    {team.name}
                                </p>
                                <p className="text-xs text-muted-foreground">{team.role}</p>
                            </div>
                            {currentTeam?.id === team.id && (
                                <Check className="w-4 h-4 text-primary" />
                            )}
                        </button>
                    ))}
                </div>

                <button
                    onClick={() => {
                        setIsOpen(false)
                        setNewTeamName("")
                        setShowCreateTeamModal(true)
                    }}
                    className="w-full px-4 py-2 flex items-center gap-2 text-xs font-medium text-primary hover:bg-primary/5 transition-colors"
                >
                    <Plus className="w-3 h-3" />
                    Create New Team
                </button>
                <button
                    onClick={() => {
                        setIsOpen(false)
                        setInviteCode("")
                        setShowJoinTeamModal(true)
                    }}
                    disabled={isJoining}
                    className="w-full px-4 py-2 flex items-center gap-2 text-xs font-medium text-muted-foreground hover:bg-muted/50 transition-colors disabled:opacity-50"
                >
                    <UserPlus className="w-3 h-3" />
                    {isJoining ? "Joining..." : "Join Team"}
                </button>
            </div>

            <div className="h-px bg-border my-1" />

            {/* Menu Items */}
            <div className="px-2">
                <Link
                    href="/profile"
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors"
                >
                    <User className="w-4 h-4" />
                    Profile Settings
                </Link>
                <button
                    onClick={() => {
                        setIsOpen(false)
                        setShowLogoutConfirm(true)
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-red-500 hover:bg-red-500/10 transition-colors"
                >
                    <LogOut className="w-4 h-4" />
                    Log Out
                </button>
            </div>
        </div>
    )

    return (
        <>
            <ConfirmDialog
                isOpen={showLogoutConfirm}
                onClose={() => setShowLogoutConfirm(false)}
                onConfirm={handleLogoutConfirm}
                title="ออกจากระบบ"
                message="คุณแน่ใจหรือไม่ว่าต้องการออกจากระบบ?"
                confirmText="ออกจากระบบ"
                cancelText="ยกเลิก"
                variant="danger"
            />
            <button
                ref={buttonRef}
                onClick={toggleDropdown}
                className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-full hover:bg-muted/50 transition-colors border border-transparent hover:border-border"
            >
                <div className="relative w-8 h-8 rounded-full bg-gradient-to-br from-primary to-purple-600 flex items-center justify-center text-white font-bold shadow-md overflow-hidden relative">
                    {currentUser.avatar && !hasImageError ? (
                        <Image
                            src={currentUser.avatar}
                            alt={currentUser.name}
                            fill
                            sizes="32px"
                            className="rounded-full object-cover"
                            onError={() => setHasImageError(true)}
                        />
                    ) : (
                        currentUser.name.charAt(0).toUpperCase()
                    )}
                </div>
                <div className="hidden md:block text-left mr-1">
                    <p className="text-xs font-bold leading-none">{currentUser.name}</p>
                    <p className="text-[10px] text-muted-foreground leading-none mt-1">{currentTeam?.name || "No Team"}</p>
                </div>
                <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform duration-200", isOpen && "rotate-180")} />
            </button>
            {isOpen && typeof document !== 'undefined' && createPortal(DropdownContent, document.body)}

            {/* Create Team Modal */}
            {showCreateTeamModal && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in-0"
                        onClick={() => !isCreatingTeam && setShowCreateTeamModal(false)}
                    />
                    <form
                        onSubmit={handleCreateTeamSubmit}
                        className="relative w-full max-w-sm bg-card border border-border rounded-2xl shadow-2xl p-6 space-y-4 animate-in zoom-in-95 fade-in-0 duration-200"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold">สร้างทีมใหม่</h3>
                            <button
                                type="button"
                                onClick={() => setShowCreateTeamModal(false)}
                                disabled={isCreatingTeam}
                                className="p-1.5 rounded-full hover:bg-muted/50 transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-muted-foreground">ชื่อทีม</label>
                            <input
                                type="text"
                                autoFocus
                                required
                                value={newTeamName}
                                onChange={(e) => setNewTeamName(e.target.value)}
                                placeholder="เช่น Hipsloth Studio"
                                className="w-full h-11 px-3.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setShowCreateTeamModal(false)}
                                disabled={isCreatingTeam}
                                className="px-4 py-2 rounded-xl text-sm font-medium border border-border hover:bg-muted/50 transition-colors"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="submit"
                                disabled={isCreatingTeam || !newTeamName.trim()}
                                className="px-4 py-2 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-2"
                            >
                                {isCreatingTeam && <Loader2 className="w-4 h-4 animate-spin" />}
                                สร้างทีม
                            </button>
                        </div>
                    </form>
                </div>,
                document.body
            )}

            {/* Join Team Modal */}
            {showJoinTeamModal && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in-0"
                        onClick={() => !isJoining && setShowJoinTeamModal(false)}
                    />
                    <form
                        onSubmit={handleJoinTeamSubmit}
                        className="relative w-full max-w-sm bg-card border border-border rounded-2xl shadow-2xl p-6 space-y-4 animate-in zoom-in-95 fade-in-0 duration-200"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold">เข้าร่วมทีม</h3>
                            <button
                                type="button"
                                onClick={() => setShowJoinTeamModal(false)}
                                disabled={isJoining}
                                className="p-1.5 rounded-full hover:bg-muted/50 transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-muted-foreground">รหัสทีม หรือ รหัสคำเชิญ (Team / Invite Code)</label>
                            <input
                                type="text"
                                autoFocus
                                required
                                value={inviteCode}
                                onChange={(e) => setInviteCode(e.target.value)}
                                placeholder="กรอกรหัสคำเชิญ..."
                                className="w-full h-11 px-3.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setShowJoinTeamModal(false)}
                                disabled={isJoining}
                                className="px-4 py-2 rounded-xl text-sm font-medium border border-border hover:bg-muted/50 transition-colors"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="submit"
                                disabled={isJoining || !inviteCode.trim()}
                                className="px-4 py-2 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-2"
                            >
                                {isJoining && <Loader2 className="w-4 h-4 animate-spin" />}
                                เข้าร่วมทีม
                            </button>
                        </div>
                    </form>
                </div>,
                document.body
            )}
        </>
    )
}
