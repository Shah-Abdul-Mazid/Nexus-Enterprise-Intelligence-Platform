import hashlib
import logging
import os
import tempfile
from datetime import datetime, timezone

import pandas as pd
from app.agents.retriever import retriever_agent
from app.api.v1.endpoints.auth import get_current_user
from app.core.config import settings
from app.db.database import get_db
from app.db.models import User
from app.db.pinecone import vector_store
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pymongo.database import Database

logger = logging.getLogger("nexus.upload")
router = APIRouter()

MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB
CHUNK_READ_SIZE = 1024 * 1024        # 1 MB


def _require_admin(current_user: User) -> None:
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin authorization required.")


def table_to_records(file_path: str, filename: str):
    records = []
    filename_lower = filename.lower()

    if filename_lower.endswith(".csv"):
        sheets = {"CSV": pd.read_csv(file_path)}
    else:
        sheets = pd.read_excel(file_path, sheet_name=None)

    for sheet_name, df in sheets.items():
        df = df.fillna("")
        df.columns = [str(col).strip() for col in df.columns]

        for idx, row in df.iterrows():
            row_data = {
                col: str(row[col]).strip()
                for col in df.columns
                if str(row[col]).strip()
            }

            if not row_data:
                continue

            text = (
                f"Source: {filename}\n"
                f"Sheet/Category: {sheet_name}\n"
                f"Row: {idx + 2}\n"
                + "\n".join([f"{k}: {v}" for k, v in row_data.items()])
            )

            metadata = {
                "text": text,
                "source": filename,
                "sheet": sheet_name,
                "row": idx + 2,
            }

            for key, value in row_data.items():
                metadata[key[:40]] = value[:500]

            records.append({"text": text, "metadata": metadata})

    return records


@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    db: Database = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)

    safe_filename = os.path.basename(file.filename or "upload.bin")
    ext = os.path.splitext(safe_filename)[1].lower()
    allowed_extensions = {".pdf", ".docx", ".doc", ".txt", ".csv", ".xlsx", ".xls"}
    if ext not in allowed_extensions:
        raise HTTPException(
            status_code=400, detail=f"File extension '{ext}' is not permitted."
        )

    os.makedirs(settings.UPLOADS_DIR, exist_ok=True)
    tmp_path = None

    try:
        total_bytes = 0
        with tempfile.NamedTemporaryFile(
            delete=False, dir=settings.UPLOADS_DIR, suffix=ext
        ) as tmp_file:
            tmp_path = tmp_file.name
            while True:
                chunk = await file.read(CHUNK_READ_SIZE)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > MAX_UPLOAD_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail="Uploaded file exceeds the 25MB size limit.",
                    )
                tmp_file.write(chunk)

        filename_lower = safe_filename.lower()

        try:
            vector_store.index.delete(filter={"source": {"$eq": safe_filename}})
        except Exception:
            pass

        vectors = []

        if filename_lower.endswith((".xlsx", ".xls", ".csv")):
            records = table_to_records(tmp_path, safe_filename)

            for i, record in enumerate(records):
                vec = retriever_agent._get_embeddings(record["text"])
                record["metadata"]["uploaded_by"] = current_user.id
                vectors.append(
                    {
                        "id": f"table_{safe_filename}_{i}",
                        "values": vec,
                        "metadata": record["metadata"],
                    }
                )
        else:
            from app.utils.unstructured_loader import advanced_partition_file

            chunks = advanced_partition_file(tmp_path)
            file_hash = hashlib.md5(safe_filename.encode()).hexdigest()[:10]

            for i, chunk in enumerate(chunks):
                vec = retriever_agent._get_embeddings(chunk)
                vectors.append(
                    {
                        "id": f"doc_{file_hash}_{i}",
                        "values": vec,
                        "metadata": {
                            "text": chunk,
                            "source": safe_filename,
                            "chunk": i,
                            "uploaded_by": current_user.id,
                        },
                    }
                )

        if vectors:
            vector_store.index.upsert(vectors=vectors)

        db["documents"].update_one(
            {"source": safe_filename},
            {
                "$set": {
                    "source": safe_filename,
                    "type": "table"
                    if filename_lower.endswith((".xlsx", ".xls", ".csv"))
                    else ext.lstrip("."),
                    "chunks": len(vectors),
                    "uploaded_by": current_user.id,
                    "updated_at": datetime.now(timezone.utc),
                }
            },
            upsert=True,
        )

        return {
            "filename": safe_filename,
            "status": "indexed",
            "chunks": len(vectors),
        }

    except HTTPException:
        raise
    except Exception:
        logger.exception("[Upload] Failed to ingest document")
        raise HTTPException(status_code=500, detail="Document processing failed.")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)


@router.get("/documents")
async def list_documents(
    db: Database = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    docs = list(
        db["documents"]
        .find({}, {"_id": 0, "source": 1, "type": 1, "chunks": 1, "updated_at": 1})
        .sort("updated_at", -1)
    )
    return {"documents": docs}


@router.delete("/documents")
async def delete_document(
    source: str = Query(..., min_length=1),
    db: Database = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)
    try:
        vector_store.index.delete(filter={"source": {"$eq": source}})
    except Exception:
        pass

    result = db["documents"].delete_many({"source": source})
    return {
        "status": "deleted",
        "source": source,
        "deleted_records": result.deleted_count,
    }
