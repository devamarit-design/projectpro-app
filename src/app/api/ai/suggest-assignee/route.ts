
import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import { authErrorResponse, requireOrganizationAccess } from "@/lib/api-auth";

export async function POST(req: Request) {
    try {
        const { taskTitle, taskDescription, teamMembers, projectContext, orgId } = await req.json();
        await requireOrganizationAccess(req, orgId);

        if (typeof taskTitle !== "string" || !taskTitle.trim() || !Array.isArray(teamMembers)) {
            return NextResponse.json(
                { error: "Invalid request payload" },
                { status: 400 }
            );
        }

        const safeTaskTitle = taskTitle.slice(0, 300);
        const safeTaskDescription = typeof taskDescription === "string" ? taskDescription.slice(0, 2000) : "No description provided.";
        const safeProjectContext = typeof projectContext === "string" ? projectContext.slice(0, 500) : "General Construction Project";
        const safeTeamMembers = teamMembers.slice(0, 100);

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            return NextResponse.json(
                { error: "GEMINI_API_KEY is not set" },
                { status: 500 }
            );
        }

        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        const prompt = `
      You are an AI Project Manager Assistant.
      
      Task: "${safeTaskTitle}"
      Description: "${safeTaskDescription}"
      Project Context: "${safeProjectContext}"
      
      Team Members (Candidates):
      ${JSON.stringify(safeTeamMembers.map((m: any) => ({
            id: m?.id,
            name: m?.name,
            role: m?.role,
            skills: Array.isArray(m?.skills) ? m.skills : []
        })), null, 2)}
      
      Your Goal: Select the ONE best assignee for this task based on their role and skills.
      
      Response Format (JSON only):
      {
        "assigneeId": "string (id of selected user)",
        "reason": "string (short explanation in Thai, max 1 sentence)"
      }
    `;

        const result = await model.generateContent({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
                responseMimeType: "application/json"
            }
        });

        const responseText = result.response.text();
        const suggestion = JSON.parse(responseText);

        return NextResponse.json(suggestion);
    } catch (error) {
        const authResponse = authErrorResponse(error);
        if (authResponse) return authResponse;
        console.error("AI Suggestion Error:", error);
        return NextResponse.json(
            { error: "Failed to generate suggestion" },
            { status: 500 }
        );
    }
}
