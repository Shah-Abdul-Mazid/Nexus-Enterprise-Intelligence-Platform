from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from pymongo.database import Database
from bson import ObjectId
import json
import logging

from app.services.rag_service import rag_service
from app.api.v1.endpoints.auth import get_current_user
from app.db.database import get_db
from app.db.models import User, Chat, Message
from app.services.feedback_service import feedback_service

logger = logging.getLogger("nexus.chat")
router = APIRouter()


class ChatRequest(BaseModel):
    message: str
    chat_id: str = None
    provider: str = None
    timezone: str = None


class FeedbackRequest(BaseModel):
    query: str
    answer: str
    is_positive: bool


@router.post("/chat")
async def chat_endpoint(
    request: ChatRequest,
    db: Database = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        from app.db.models import get_localized_now

        client_tz = request.timezone or "Asia/Dhaka"
        if client_tz == "auto":
            client_tz = "Asia/Dhaka"

        # 1. Get or Create Chat Session
        if request.chat_id:
            if not ObjectId.is_valid(request.chat_id):
                raise HTTPException(status_code=400, detail="Invalid chat_id format.")
            raw_chat = db["chats"].find_one({
                "_id": ObjectId(request.chat_id),
                "user_id": current_user.id,
            })
            if not raw_chat:
                raise HTTPException(status_code=404, detail="Chat session not found")
            chat = Chat(raw_chat)
            now_local, _ = get_localized_now(client_tz)
            db["chats"].update_one(
                {"_id": ObjectId(request.chat_id)},
                {"$set": {"updated_at": now_local}}
            )
        else:
            doc = Chat.new_doc(user_id=current_user.id, title=request.message[:50], tz_name=client_tz)
            result = db["chats"].insert_one(doc)
            doc["_id"] = result.inserted_id
            chat = Chat(doc)

        # 2. Save User Message
        user_msg_doc = Message.new_doc(chat_id=chat.id, role="user", content=request.message, tz_name=client_tz)
        db["messages"].insert_one(user_msg_doc)

        # 3. Get AI Response
        response = await rag_service.answer_query(request.message, provider=request.provider)

        # 4. Save Assistant Message
        assistant_msg_doc = Message.new_doc(
            chat_id=chat.id,
            role="assistant",
            content=response["answer"],
            sources=json.dumps(response.get("sources", [])),
            agent_logs=json.dumps(response.get("agent_logs", [])),
            tz_name=client_tz,
        )
        db["messages"].insert_one(assistant_msg_doc)

        # Return response with chat_id and timestamps for localized UI rendering
        response["chat_id"] = chat.id
        response["created_at"] = assistant_msg_doc["created_at"].isoformat()
        response["user_created_at"] = user_msg_doc["created_at"].isoformat()
        response["timezone"] = client_tz
        return response

    except HTTPException:
        raise
    except Exception:
        logger.exception("[Chat] Failed to process chat request")
        raise HTTPException(status_code=500, detail="Failed to process chat request.")


@router.post("/feedback")
async def feedback_endpoint(
    request: FeedbackRequest,
    current_user: User = Depends(get_current_user),
):
    try:
        if request.is_positive:
            feedback_service.save_positive_feedback(request.query, request.answer)
        return {"status": "success", "message": "Feedback recorded"}
    except Exception:
        logger.exception("[Chat] Failed to record feedback")
        raise HTTPException(status_code=500, detail="Failed to record feedback.")
