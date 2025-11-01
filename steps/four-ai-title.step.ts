import { EventConfig } from "motia"

// Step 04 - OpenAI GPT-4 to generate improved titles
export const config: any = {
    name: "GenerateAITitles",
    type: "event",
    subscribes: ["yt.videos.fetched"],
    emits: ["yt.titles.ready", "yt.titles.error"]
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
    let email: string | undefined

    try {
        const data = eventData || {}

        jobID = data.jobID
        email =  data.email
        const channelName = data.channelName
        const videos = data.videos

        logger.info(`Resolving YouTube Channel `, { jobID, videoCount: videos.length })

        const OPENAI_API_KEY = process.env.OPENAI_API_KEY

        if (!OPENAI_API_KEY) {
            throw new Error("OpenAI API not configured")
        }

        const jobData = await state.get(`job:${jobID}`)

        await state.set(`job:${jobID}`, {
            ...jobData,
            status: "generating titles",
        })

        const videoTitles = videos.map((v: Video, idx: number) => `${idx + 1}. "${v.title}"`).join("\n")

        const prompt = `
            You are a YouTube Title optimization expert. Below are ${videos.length} videos from the channel ${channelName}
            For each title, provide - 
            1. An improved version that is more engaging, SEO friendly, and likely to get more clicks
            2. A brief rational (1 - 2 sentence) explaining why the improved titles is better
            
            Guidelines - 
            - Keep the core topic and authenticity
            - Use action verbs, numbers, and specific value propositions
            - Make it curiosity-inducing without being clickbait
            - Optimise for searchability and clarity
            
            Videos Titles - ${videoTitles}
            
            Respond in JSON format - 
            {
                "titles" : [
                    "original: "",
                    "improved": "",
                    "rational": ""
                ]
            }
        `

        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${OPENAI_API_KEY}`
            },
            body: JSON.stringify({
                model: `gpt-4o-mini`,
                messages: [
                    { role: "system", content: "You are a YouTube SEO and engagement expert who helps creators write better video titles." },
                    { role: "user", content: prompt }
                ],
                temperature: 0.7,
                response_format: { type: "json_object" }
            })
        })

        if(!response.ok) {
            const errorData = await response.json()
            throw new Error(`OPENAI API Error, ${errorData.error?.message} || 'Unknown error'`)
        }

        const aiResponse = await response.json()
        const aiContent = aiResponse.choices[0].message.content
        const parsedResponse = JSON.parse(aiContent)

        const improvedTitles: ImprovedTitles[] = parsedResponse.titles.map((title: any, idx: number) => ({
            original: title.original,
            improved: title.improved,
            rational: title.rational,
            url: videos[idx].url
        }))

        logger.info(`Titles generated successfully.`, { jobID, count: improvedTitles.length })

        await state.set(`job:${jobID}`, {
            ...jobData,
            status: "Titles ready",
            improvedTitles
        })

        await emit({
            topic: "yt.titles.ready",
            data: {
                jobID,
                channelName,
                improvedTitles,
                email
            }
        })

    } catch(error: any) {
        logger.error("Error Generating Titles", { error: error.message })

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
            topic: "yt.titles.error",
            data: {
                jobID,
                email,
                error: "Failed to fetched Improved Titles. Please try later again."
            }
        })
    }
}