import { EventConfig } from "motia"

// Step 03 - Gets latest 5 videos from channel
export const config: any = {
    name: "FetchVideos",
    type: "event",
    subscribes: ["yt.channel.resolved"],
    emits: ["yt.videos.fetched", "yt.videos.error"]
}

interface Video {
    videoId: string
    title: string
    url: string
    publishedAt: string
    thumbnail: string
}

export const handler = async (eventData: any, { emit, logger, state }: any) => {
    let jobID: string | undefined
    let email: string | undefined

    try {
        const data = eventData || {}

        jobID = data.jobID
        email =  data.email
        const channel = data.channel
        const channelName = data.channelName
        const channelId = data.channelId

        logger.info(`Resolving YouTube Channel `, { jobID, channel })

        const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY

        if (!YOUTUBE_API_KEY) {
            throw new Error("YoTube API not configured")
        }

        const jobData = await state.get(`job:${jobID}`)
        await state.get(`job:${jobID}`, {
            ...jobData,
            status: "Resolving Videos"
        })

        const searchURL = `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${channelId}&order=date&type=video&maxResults=5&key=${YOUTUBE_API_KEY}`

        const response = await fetch(searchURL)
        const youtubeData = await response.json()

        if (!youtubeData.items || youtubeData.items.length === 0) {
            logger.warn(`No videos found`, { jobID, channelId })

            await state.set(`job:${jobID}`, {
                ...jobData,
                status: "failed",
                error: "Videos not found"
            })

            await emit({
                topic: "yt.videos.error",
                data: {
                    jobID,
                    email,
                    error: "No Videos found for this Channel"
                }
            })
            return
        }

        const videos: Video[] = youtubeData.items.map((item: any) => ({
            videoId: item.id.videoId,
            title: item.snippet.title,
            url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
            publishedAt: item.snippet.publishedAt,
            thumbnail: item.snippet.thumbnails.default.url
        }))

        logger.info(`Videos fetched successfully`, {
            jobID,
            videosCount: videos.length
        })

        await state.set(`job:${jobID}`, {
            ...jobData,
            status: "success",
            videos
        })

        await emit({
            topic: "yt.videos.fetched",
            data: {
                jobID,
                channelName,
                videos,
                email
            }
        })
    } catch(error: any) {
        logger.error("Error resolving Videos", { error: error.message })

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
            topic: "yt.videos.error",
            data: {
                jobID,
                email,
                error: "Failed to fetched Videos. Please try later again."
            }
        })
    }
}