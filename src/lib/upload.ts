"use client"

import { storage } from "./firebase"
import { ref, uploadBytes, getDownloadURL } from "firebase/storage"

/**
 * Upload an image to Firebase Storage
 * @param file - The file to upload
 * @param path - The storage path (e.g., "projects/cover-images")
 * @returns The download URL of the uploaded image
 */
export async function uploadImage(file: File, path: string): Promise<string> {
    try {
        const timestamp = Date.now()
        const fileName = `${timestamp}_${file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`
        const storageRef = ref(storage, `${path}/${fileName}`)

        await uploadBytes(storageRef, file)
        const downloadURL = await getDownloadURL(storageRef)

        return downloadURL
    } catch (error) {
        console.error("Firebase Storage upload failed:", error)
        throw error
    }
}

export async function uploadMultipleImages(files: File[], path: string): Promise<string[]> {
    const uploadPromises = files.map(file => uploadImage(file, path))
    return Promise.all(uploadPromises)
}

import imageCompression from 'browser-image-compression'

export interface UploadResult {
    originalUrl: string
    thumbnailUrl: string
}

export interface MultiUploadResult {
    originalUrls: string[]
    thumbnailUrl: string
}

/**
 * Compresses a receipt image aggressively so it never stores huge raw files (e.g. 5-10MB mobile photos).
 * Keeps text sharp while reducing file size to ~300-600KB max.
 */
export async function compressReceiptImage(file: File): Promise<File> {
    // If file is already small (e.g. < 250KB), return as is
    if (file.size <= 250 * 1024) return file

    try {
        const options = {
            maxSizeMB: 0.7, // Target < 700KB
            maxWidthOrHeight: 1600, // 1600px is crystal clear for reading tiny bill text
            useWebWorker: true,
            initialQuality: 0.8
        }
        const compressedBlob = await imageCompression(file, options)
        return new File([compressedBlob], file.name, { type: file.type || "image/jpeg" })
    } catch (err) {
        console.warn("Receipt compression failed, falling back to original file:", err)
        return file
    }
}

/**
 * Uploads an image with a generated thumbnail, compressing the main image if needed.
 */
export async function uploadWithThumbnail(file: File, path: string): Promise<UploadResult> {
    try {
        // Compress main file first so we don't store bloated multi-megabyte originals
        const processedFile = await compressReceiptImage(file)

        // 1. Upload Main Compressed Image
        const originalUrlPromise = uploadImage(processedFile, path)

        // 2. Generate Thumbnail (Client-side)
        const options = {
            maxSizeMB: 0.2, // Max 200KB for thumbnail
            maxWidthOrHeight: 600, // Max 600px width/height
            useWebWorker: true,
            initialQuality: 0.7
        }

        let thumbnailFile: File | null = null
        try {
            thumbnailFile = await imageCompression(processedFile, options)
        } catch (error) {
            console.error("Thumbnail generation failed, using processed file", error)
            thumbnailFile = processedFile // Fallback
        }

        // 3. Upload Thumbnail
        const thumbName = `thumb_${processedFile.name}`
        const finalThumbFile = new File([thumbnailFile], thumbName, { type: thumbnailFile.type || "image/jpeg" })
        const thumbnailUrlPromise = uploadImage(finalThumbFile, path)

        const [originalUrl, thumbnailUrl] = await Promise.all([originalUrlPromise, thumbnailUrlPromise])

        return { originalUrl, thumbnailUrl }
    } catch (error) {
        console.error("Upload with thumbnail failed", error)
        throw error
    }
}

/**
 * Uploads multiple receipt images, auto-compressing each one and generating a primary thumbnail.
 */
export async function uploadMultipleReceipts(files: File[], path: string): Promise<MultiUploadResult> {
    if (files.length === 0) {
        return { originalUrls: [], thumbnailUrl: "" }
    }

    try {
        // Process and upload all files in parallel
        const results = await Promise.all(
            files.map(file => uploadWithThumbnail(file, path))
        )

        return {
            originalUrls: results.map(r => r.originalUrl),
            thumbnailUrl: results[0]?.thumbnailUrl || results[0]?.originalUrl || ""
        }
    } catch (error) {
        console.error("uploadMultipleReceipts failed", error)
        throw error
    }
}

/**
 * Compresses a receipt File or image URL/data-URL to a compact JPEG data URL using Canvas
 * (no Web Worker dependency, reliable on mobile WebViews and keeps payload well under 1 MB).
 */
export async function compressReceiptToDataUrl(
    input: File | string,
    maxDim: number = 1400,
    quality: number = 0.78
): Promise<string> {
    if (typeof window === "undefined") {
        throw new Error("compressReceiptToDataUrl can only run in browser")
    }

    const srcUrl = typeof input === "string" ? input : URL.createObjectURL(input)
    try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new window.Image()
            el.onload = () => resolve(el)
            el.onerror = () => reject(new Error("Failed to decode receipt image"))
            el.src = srcUrl
        })

        let { width, height } = img
        if (width > maxDim || height > maxDim) {
            if (width >= height) {
                height = Math.round((height * maxDim) / width)
                width = maxDim
            } else {
                width = Math.round((width * maxDim) / height)
                height = maxDim
            }
        }

        const canvas = window.document.createElement("canvas")
        canvas.width = Math.max(1, width)
        canvas.height = Math.max(1, height)
        const ctx = canvas.getContext("2d")
        if (!ctx) {
            throw new Error("Canvas context unavailable")
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        return canvas.toDataURL("image/jpeg", quality)
    } finally {
        if (typeof input !== "string") {
            URL.revokeObjectURL(srcUrl)
        }
    }
}

/**
 * Sends a receipt image to /api/scan-receipt with automatic canvas compression,
 * 401 token refresh retry, 1x transient network retry, and readable error messages.
 */
export async function requestReceiptScan(
    imageSrc: string,
    orgId: string,
    getToken: (forceRefresh?: boolean) => Promise<string | undefined>
): Promise<any> {
    let imageToSend = imageSrc
    if (imageToSend.length > 1_500_000) {
        try {
            imageToSend = await compressReceiptToDataUrl(imageToSend, 1200, 0.72)
        } catch (err) {
            console.warn("Pre-scan re-compression failed, sending existing image:", err)
        }
    }

    const sendOnce = async (token: string) => {
        const response = await fetch("/api/scan-receipt", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ image: imageToSend, orgId }),
        })

        const rawText = await response.text()
        let result: any = {}
        try {
            result = rawText ? JSON.parse(rawText) : {}
        } catch {
            result = { error: rawText }
        }
        return { response, result }
    }

    let token = await getToken(false)
    if (!token) {
        throw new Error("กรุณาเข้าสู่ระบบใหม่อีกครั้ง (Authentication required)")
    }

    let attemptResult: { response: Response; result: any }
    try {
        attemptResult = await sendOnce(token)
    } catch (networkErr: any) {
        // Retry once after brief delay for transient mobile network drops
        await new Promise(resolve => setTimeout(resolve, 500))
        try {
            attemptResult = await sendOnce(token)
        } catch (retryErr: any) {
            const msg = String(retryErr?.message || networkErr?.message || "")
            if (msg.toLowerCase().includes("failed to fetch") || msg.toLowerCase().includes("network")) {
                throw new Error("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบอินเทอร์เน็ตหรือลดขนาดรูปภาพ แล้วลองใหม่")
            }
            throw retryErr
        }
    }

    if (attemptResult.response.status === 401) {
        const freshToken = await getToken(true)
        if (freshToken) {
            attemptResult = await sendOnce(freshToken)
        }
    }

    const { response, result } = attemptResult
    if (!response.ok || !result?.success) {
        if (response.status === 413) {
            throw new Error("ไฟล์ภาพมีขนาดใหญ่เกินไป กรุณาถ่ายใหม่หรือย่อขนาดภาพแล้วลองอีกครั้ง")
        }
        if (response.status === 504) {
            throw new Error("เซิร์ฟเวอร์ใช้เวลาประมวลผลนานเกินกำหนด กรุณาลองใหม่อีกครั้ง")
        }
        throw new Error(result?.error || `สแกนบิลไม่สำเร็จ (HTTP ${response.status})`)
    }

    return result.data
}

