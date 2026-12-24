import {streamText} from 'ai';
import {createOpenRouter} from '@openrouter/ai-sdk-provider';
import {randomUUID} from 'node:crypto';
import {chatSchema} from '@/lib/chat/schema';
import {guard,handoffMessage,MAX_QUESTIONS,optionalRedis,systemPrompt,ttl} from '@/lib/chat/server';
export const maxDuration=30;
export async function POST(request:Request){if(process.env.CHAT_ENABLED!=='true'||(process.env.VERCEL_ENV&&process.env.VERCEL_ENV!=='production'))return Response.json({code:'disabled'},{status:503});try{if(Number(request.headers.get('content-length')??0)>16000)return Response.json({code:'invalid_input'},{status:400});const denied=await guard(request);if(denied)return denied;const raw=await request.text();if(raw.length>16000)return Response.json({code:'invalid_input'},{status:400});let input;try{input=chatSchema.safeParse(JSON.parse(raw));}catch{return Response.json({code:'invalid_input'},{status:400});}if(!input.success)return Response.json({code:'invalid_input'},{status:400});// Handled here rather than in the prompt: a model asked to "stop after six"
// obeys unreliably, and this also avoids paying for the call.
if(input.data.messages.filter(message=>message.role==='user').length>MAX_QUESTIONS)return new Response(await handoffMessage(),{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
const redis=optionalRedis();
if(redis){const day=new Date().toISOString().slice(0,10);const key=`portfolio:global:${day}`;const count=await redis.incr(key);if(count===1)await redis.expire(key,86400);if(count>Number(process.env.CHAT_DAILY_GLOBAL_LIMIT??100))return Response.json({code:'daily_cap'},{status:429});}if(!process.env.OPENROUTER_API_KEY)return Response.json({code:'unavailable'},{status:503});const id=randomUUID();const provider=createOpenRouter({apiKey:process.env.OPENROUTER_API_KEY});const result=streamText({model:provider(process.env.CHAT_MODEL??'google/gemini-3.5-flash-lite',{reasoning:{effort:'minimal'}}),system:await systemPrompt(),messages:input.data.messages.slice(-12),maxOutputTokens:400,temperature:.4,
// Llama degenerates into repetition loops ("Please rest/hold rest/hold…")
// when it cannot decide between two canned replies. The penalties make a
// repeated token progressively less likely, so a stuck reply ends instead.
frequencyPenalty:.6,presencePenalty:.3,abortSignal:AbortSignal.timeout(25000),onFinish:async({text,usage})=>{console.info('chat complete',{tokens:usage.totalTokens});if(input.data.improve&&redis)await redis.set(`portfolio:question:${id}`,{question:input.data.messages.at(-1)!.content,modelAnswer:text,askedAt:new Date().toISOString(),rating:null},{ex:ttl});}});return result.toTextStreamResponse({headers:{'X-Question-ID':id,'Cache-Control':'no-store'}});}catch{console.error('Chat request failed');return Response.json({code:'unavailable'},{status:503});}}
