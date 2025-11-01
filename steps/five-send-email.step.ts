import { EventConfig } from "motia"

// Step 05 - Send formatted Email
export const config: any = {
    name: "SendEmail",
    type: "event",
    subscribes: ["yt.titles.ready"],
    emits: ["yt.email.send"]
}

interface Video {
    videoId: string
    title: string
    url: string
    publishedAt: string
    thumbnail: string
}

interface ImprovedTitles {
    original: string
    improved: string
    rational: string
    url: string
}

export const handler = async (eventData: any, { emit, logger, state }: any) => {
    let jobID: string | undefined

    try {
        const data = eventData || {}
        jobID = data.jobId
        const email = data.email
        const channelName = data.channelName
        const improvedTitles = data.improvedTitles

        logger.info("Sending Email", { jobID, email, titleCount: improvedTitles.length })

        const RESEND_API_KEY = process.env.RESEND_API_KEY
        const RESEND_FROM_EMAIL = process.env.RESEND_FROM_EMAIL

        if (!RESEND_API_KEY) {
            throw new Error("Resend API not configured")
        }

        const jobData = await state.get(`job:${jobID}`)

        await state.set(`job:${jobID}`, {
            ...jobData,
            status: "Sending Email",
        })

        const emailText = generateEmailText(channelName, improvedTitles)

        const response = await fetch(`https://api.resend.com/emails`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${RESEND_API_KEY}`
            },
            body: JSON.stringify({
                from: RESEND_FROM_EMAIL,
                to: [email],
                subject: `New Titles for ${channelName}`,
                text: emailText
            })
        })

        if(!response.ok) {
            const errorData = await response.json()
            throw new Error(
                `OpenAI API Error: ${errorData.message} || "Unknown Email Error`
            )
        }

        const emailResult = await response.json()

        logger.info("Email send successfully", {
            jobID,
            email,
            emailId: emailResult.id
        })

        await state.set(`job:${jobID}`, {
            ...jobData,
            status: "Email send successfully",
            emailId: emailResult.id,
            completedAt: new Date().toISOString(),
        })

        await emit({
            topic: "yt.email.send",
            data: {
                jobID,
                email,
                emailId: emailResult.id
            }
        })

    } catch(error: any) {
        logger.error("Error Sending Email", { error: error.message })

        if (!jobID) {
            logger.error("Cannot send error notifications - missing jobID or email")
            return
        }

        const jobData = await state.get(`job:${jobID}`)

        await state.set(`job:${jobID}`, {
            ...jobData,
            status: "failed",
            error: error.message
        })
    }
}

function generateEmailText(
    channelName: string,
    titles: ImprovedTitles[]
): string {
    let text = `YouTube Title Doctor - Improved Titles for ${channelName}\n`
    text += `${"=".repeat(60)}\n\n`

    titles.forEach((title, index) => {
        text += `Video ${index + 1}:\n`
        text += `-----------\n`
        text += `Original: ${title.original}\n`
        text += `Improved: ${title.improved}\n`
        text += `Why: ${title.rational}\n`
        text += `Watch: ${title.url}\n\n`
    })

    text += `${"=".repeat(60)}\n\n`
    text += `Powered by Motia.dev\n`

    return text
}
