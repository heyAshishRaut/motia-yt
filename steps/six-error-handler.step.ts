import { EventConfig } from "motia"

// Step 06 - Error Handling
export const config: any = {
    name: "ErrorHandler",
    type: "event",
    subscribes: ["yt.channel.error", "yt.videos.error", "yt.titles.error"],
    emits: ["yt.error.notified"]
}

export const handler = async (eventData: any, { emit, logger, state }: any) => {
    try {
        const data = eventData || {}
        const jobID = data.jobId
        const email = data.email
        const error = data.error

        logger.info("Handling Error ", {
            jobID,
            email
        })

        const RESEND_API_KEY = process.env.RESEND_API_KEY
        const RESEND_FROM_EMAIL = process.env.RESEND_FROM_EMAIL

        if (!RESEND_API_KEY) {
            throw new Error("Resend API not configured")
        }

        const emailText = `
    We are facing some issues in generating better titles for you channel.
    `

        const response = await fetch(`https://api.resend.com/emails`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${RESEND_API_KEY}`
            },
            body: JSON.stringify({
                from: RESEND_FROM_EMAIL,
                to: [email],
                subject: `Error`,
                text: emailText
            })
        })

        if(!response.ok) {
            const errorData = await response.json()
            throw new Error(
                `Error: ${errorData.message} || "Unknown Email Error`
            )
        }

        const emailResult = await response.json()

        await emit({
            topic: "yt.error.notified",
            data: {
                jobID,
                email,
                emailId: emailResult.id
            }
        })
    } catch (error) {
        logger.error("Failed to send error notification")
    }
}