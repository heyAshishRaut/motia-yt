import { ApiRouteConfig } from "motia"

// A config object: Tells Motia what the Step does (e.g., is it an API endpoint? A background job? An event handler?).
// A handler function: The actual code that runs when the Step is triggered.

// Step 01 - Accept channel name and user email to start the workflow
export const config: ApiRouteConfig = {
    name: "SubmitChannel",
    type: "api",
    path: "/submit",
    method: "POST",
    emits: ["yt.submit"]
}

interface SubmitRequest {
    channel: string
    email: string
}

export const handler = async (req: any, { emit, logger, state }: any) => {
    try {
        logger.info("Received submission request", {
            body: req.body
        })

        const { channel, email } = req.body as SubmitRequest

        if(!channel || !email) {
            return {
                status: 400,
                body: {
                    error: "Missing required fields."
                }
            }
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if(!emailRegex.test(email)) {
            return {
                status: 400,
                body: {
                    error: "Invalid Email"
                }
            }
        }

        const jobID = `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

        await state.set(`job:${jobID}`, {  // in which memory does it get stored, it is like a variable in TS
            jobID,
            channel,
            email,
            status: "queued",
            createdAt: new Date().toISOString()
        })

        logger.info("Job Created - ", { jobID, channel, email })

        await emit({
            topic: "yt.submit",
            data: {
                jobID,
                channel,
                email
            }
        })

        return {
            status: 201,
            body: {
                success: true,
                jobID,
                message: "Request has been queued. You'll receive an email soon."
            }
        }
    }
    catch(error: any) {
        logger.error("Error in submission handler", { error: error.message })
        return {
            status: 500,
            body: {
                error: "Internal Server Error"
            }
        }
    }
}