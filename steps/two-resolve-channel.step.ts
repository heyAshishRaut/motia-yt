import { EventConfig } from "motia"

// Step 02 - Convert YouTube handle to channel ID using YouTube data API
export const config: any = {
    name: "ResolveChannel",
    type: "event",
    subscribes: ["yt.submit"],
    emits: ["yt.channel.resolved", "yt.channel.error"]
}

export const handler = async (eventData: any, { emit, logger, state }: any) => {
    let jobID: string | undefined
    let email: string | undefined

    try {
        const data = eventData || {}

        jobID = data.jobID
        email =  data.email
        const channel = data.channel

        logger.info("Resolving YouTube Channel", { jobID, channel })

        const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY

        if (!YOUTUBE_API_KEY) {
            throw new Error("YoTube API not configured")
        }

        const jobData = await state.get(`job:${jobID}`)
        await state.set(`job:${jobID}`, {
            ...jobData,
            status: "resolving channel"
        })

        let channelID: string | null = null
        let channelName: string = ""

        if (channel.startsWith(`@`)) {
            const handle = channel.substring(1)

            const searchURL = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(
                handle
            )}&key=${YOUTUBE_API_KEY}`

            const searchResponse = await fetch(searchURL)
            const searchData = await searchResponse.json()

            if (searchData.items && searchData.items.length > 0) {
                channelID = searchData.items[0].snippet.channelId
                channelName = searchData.items[0].snippet.title
            }
        }
        else {
            const searchURL = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(
                channel
            )}&key=${YOUTUBE_API_KEY}`

            const searchResponse = await fetch(searchURL)
            const searchData = await searchResponse.json()

            if (searchData.items && searchData.items.length > 0) {
                channelID = searchData.items[0].snippet.channelId
                channelName = searchData.items[0].snippet.title
            }
        }

        if (!channelID) {
            logger.error(`Channel not found`, { channel })

            await state.set(`job:${jobID}`, {
                ...jobData,
                status: "failed",
                error: "Channel not found"
            })

            await emit({
                topic: "yt.channel.error",
                data: {
                    jobID,
                    email,
                }
            })
            return
        }

        await emit({
            topic: "yt.channel.resolved",
            data: {
                jobID,
                email,
                channel,
                channelName,
                channelId: channelID
            }
        })
        return
    }

    catch (error: any) {
        logger.error("Error resolving channel", { error: error.message })

        if (!jobID || !email) {
            logger.error("Cannot send error notifications - missing jobID or email")
            return
        }

        const jobData = await state.get(`job:${jobID}`)

        await state.set(`job:${jobID}`, {
            ...jobData,
            status: "failed",
            error: error.message
        })

        await emit({
            topic: "yt.channel.error",
            data: {
                jobID,
                email,
                error: "Failed to resolve channel. Please try again"
            }
        })
    }
}