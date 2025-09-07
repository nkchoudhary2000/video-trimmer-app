import os
import csv
import subprocess
import time
import shutil
from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel
from typing import List, Optional
import re 

# --- Configuration ---
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
THUMBNAILS_DIR = os.path.join(BASE_DIR, "thumbnails")
STATIC_DIR = os.path.join(BASE_DIR, "static")
OUTPUT_DIR = os.path.join(BASE_DIR, "final_clips")
CSV_FILE_PATH = os.path.join(BASE_DIR, "segments.csv")

CURRENT_VIDEO_DIRECTORY: Optional[str] = None

os.makedirs(THUMBNAILS_DIR, exist_ok=True)
os.makedirs(OUTPUT_DIR, exist_ok=True)

app = FastAPI()

# --- Pydantic Models ---
class VideoFile(BaseModel):
    filename: str
    thumbnail_url: str

class DirectoryData(BaseModel):
    directory_path: str

class Segment(BaseModel):
    filename: str
    start_time: str
    end_time: str

# ▼▼▼ NEW MODEL ▼▼▼
class SegmentsUpdateRequest(BaseModel):
    filename: str
    segments: List[dict] # Expects a list of {'start_time': '...', 'end_time': '...'}

# --- Helper Functions (unchanged) ---
def generate_thumbnail(video_path, thumbnail_path):
    if os.path.exists(thumbnail_path):
        return
    try:
        cmd = ['ffmpeg', '-i', video_path, '-ss', '00:00:01.000', '-vframes', '1', '-vf', 'scale=160:-1', thumbnail_path]
        subprocess.run(cmd, check=True, capture_output=True, text=True)
    except Exception as e:
        print(f"Error generating thumbnail for {video_path}: {e}")
        placeholder = os.path.join(STATIC_DIR, 'placeholder.png')
        if os.path.exists(placeholder):
            shutil.copy(placeholder, thumbnail_path)

# --- API Endpoints ---

@app.get("/")
async def read_root():
    return FileResponse(os.path.join(STATIC_DIR, 'index.html'))

@app.post("/api/list_videos", response_model=List[VideoFile])
async def list_videos(data: DirectoryData):
    global CURRENT_VIDEO_DIRECTORY
    video_dir = data.directory_path
    if not os.path.isdir(video_dir):
        raise HTTPException(status_code=404, detail="Video directory not found.")
    
    CURRENT_VIDEO_DIRECTORY = video_dir
    video_files = []
    supported_formats = ('.mp4', '.mov', '.avi', '.mkv', '.webm')

    for root, _, files in os.walk(video_dir):
        for filename in sorted(files):
            if filename.lower().endswith(supported_formats):
                full_video_path = os.path.join(root, filename)
                relative_video_path = os.path.relpath(full_video_path, video_dir)
                safe_thumbnail_name = relative_video_path.replace(os.path.sep, '_')
                thumbnail_filename = f"{os.path.splitext(safe_thumbnail_name)[0]}.png"
                thumbnail_path = os.path.join(THUMBNAILS_DIR, thumbnail_filename)
                generate_thumbnail(full_video_path, thumbnail_path)
                video_files.append(
                    VideoFile(filename=relative_video_path, thumbnail_url=f"/thumbnails/{thumbnail_filename}")
                )
    return video_files

def clear_directory(directory_path):
    for filename in os.listdir(directory_path):
        file_path = os.path.join(directory_path, filename)
        try:
            if os.path.isfile(file_path) or os.path.islink(file_path):
                os.unlink(file_path)
            elif os.path.isdir(file_path):
                shutil.rmtree(file_path)
        except Exception as e:
            print(f'Failed to delete {file_path}. Reason: {e}')

@app.post("/api/reset")
async def reset_application_state():
    try:
        if os.path.exists(CSV_FILE_PATH):
            os.remove(CSV_FILE_PATH)
        clear_directory(OUTPUT_DIR)
        clear_directory(THUMBNAILS_DIR)
        return {"status": "success", "message": "Application has been reset."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"An error occurred during reset: {str(e)}")

@app.get("/video_content/{filename:path}")
async def get_video_content(filename: str, request: Request):
    if CURRENT_VIDEO_DIRECTORY is None:
        raise HTTPException(status_code=400, detail="Video directory not set.")
    
    video_path = os.path.join(CURRENT_VIDEO_DIRECTORY, filename)

    if not os.path.abspath(video_path).startswith(os.path.abspath(CURRENT_VIDEO_DIRECTORY)):
         raise HTTPException(status_code=403, detail="Forbidden")

    if not os.path.exists(video_path):
        raise HTTPException(status_code=404, detail="Video file not found.")

    file_size = os.path.getsize(video_path)
    range_header = request.headers.get('Range')

    if range_header:
        start_byte_str, end_byte_str = "", ""
        match = re.search(r'bytes=(\d*)-(\d*)', range_header)
        if match:
            start_byte_str = match.group(1)
            end_byte_str = match.group(2)

        start_byte = int(start_byte_str) if start_byte_str else 0
        end_byte = int(end_byte_str) if end_byte_str else file_size - 1
        
        # Ensure the range is valid
        end_byte = min(end_byte, file_size - 1)
        length = end_byte - start_byte + 1

        if length < 0:
            raise HTTPException(status_code=416, detail="Range Not Satisfiable")

        def iterfile():
            with open(video_path, 'rb') as f:
                f.seek(start_byte)
                bytes_to_read = length
                while bytes_to_read > 0:
                    chunk = f.read(min(65536, bytes_to_read)) # Read in 64k chunks
                    if not chunk:
                        break
                    bytes_to_read -= len(chunk)
                    yield chunk

        headers = {
            'Content-Range': f'bytes {start_byte}-{end_byte}/{file_size}',
            'Content-Length': str(length),
            'Accept-Ranges': 'bytes',
        }
        return StreamingResponse(iterfile(), status_code=206, headers=headers, media_type="video/mp4")
    
    # Fallback for browsers that don't send a range header
    def full_iterator():
        with open(video_path, "rb") as f:
            while chunk := f.read(65536):
                yield chunk

    headers = {
        'Content-Length': str(file_size),
        'Accept-Ranges': 'bytes',
    }
    return StreamingResponse(full_iterator(), headers=headers, media_type="video/mp4")

@app.get("/api/get_segments/{filename:path}")
async def get_segments(filename: str):
    if not os.path.exists(CSV_FILE_PATH):
        return JSONResponse(content=[])
    segments = []
    with open(CSV_FILE_PATH, mode='r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            if row.get('filename') == filename:
                segments.append({"start_time": row.get('start_time'), "end_time": row.get('end_time')})
    return JSONResponse(content=segments)

# NOTE: /api/save_segment is now replaced by /api/update_all_segments from the frontend
# It is kept here in case you want to use it for other purposes, but the UI won't call it.
@app.post("/api/save_segment")
async def save_segment(segment: Segment):
    file_exists = os.path.exists(CSV_FILE_PATH)
    try:
        with open(CSV_FILE_PATH, mode='a', newline='', encoding='utf-8') as f:
            writer = csv.writer(f)
            if not file_exists or os.path.getsize(CSV_FILE_PATH) == 0:
                writer.writerow(['filename', 'start_time', 'end_time'])
            writer.writerow([segment.filename, segment.start_time, segment.end_time])
        return {"status": "success", "message": "Segment saved."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ▼▼▼ NEW ENDPOINT TO HANDLE ALL UPDATES/DELETES FOR A VIDEO ▼▼▼
@app.post("/api/update_all_segments")
async def update_all_segments(request: SegmentsUpdateRequest):
    all_rows = []
    # Read all existing rows from the CSV, if it exists
    if os.path.exists(CSV_FILE_PATH):
        with open(CSV_FILE_PATH, mode='r', newline='', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            # Keep rows that are NOT for the current video file
            for row in reader:
                if row['filename'] != request.filename:
                    all_rows.append(row)

    # Add the updated segments for the current video file
    for segment in request.segments:
        all_rows.append({
            'filename': request.filename,
            'start_time': segment['start_time'],
            'end_time': segment['end_time']
        })
    
    # Write everything back to the CSV, overwriting the old content
    try:
        with open(CSV_FILE_PATH, mode='w', newline='', encoding='utf-8') as f:
            if not all_rows: # If there are no segments left at all
                # You can either leave the file empty or write just the header
                writer = csv.writer(f)
                writer.writerow(['filename', 'start_time', 'end_time'])
            else:
                writer = csv.DictWriter(f, fieldnames=['filename', 'start_time', 'end_time'])
                writer.writeheader()
                writer.writerows(all_rows)
        return {"status": "success", "message": "Segments updated successfully."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to write to CSV: {str(e)}")


@app.post("/api/final_cut")
async def final_cut(data: DirectoryData):
    video_directory = data.directory_path
    if not os.path.exists(CSV_FILE_PATH):
        raise HTTPException(status_code=404, detail="CSV file not found.")
    if not os.path.isdir(video_directory):
        raise HTTPException(status_code=404, detail="Video directory not found.")
    
    try:
        with open(CSV_FILE_PATH, mode='r', encoding='utf-8') as csvfile:
            csv_reader = csv.DictReader(csvfile)
            segment_counters = {}
            for row in csv_reader:
                filename = row['filename']
                start_time = row['start_time']
                end_time = row['end_time']
                video_path = os.path.join(video_directory, filename)

                if not os.path.exists(video_path):
                    print(f"Warning: Video file not found, skipping - {video_path}")
                    continue

                base_fn, ext = os.path.splitext(filename)
                safe_base_fn = base_fn.replace(os.path.sep, '_')
                segment_counters.setdefault(safe_base_fn, 0)
                segment_counters[safe_base_fn] += 1
                segment_num = segment_counters[safe_base_fn]
                timestamp = int(time.time())
                
                output_filename = f"{safe_base_fn}_segment{segment_num}_{timestamp}{ext}"
                output_path = os.path.join(OUTPUT_DIR, output_filename)
                
                ffmpeg_command = ['ffmpeg', '-i', video_path, '-ss', start_time, '-to', end_time, '-c', 'copy', '-y', output_path]
                subprocess.run(ffmpeg_command, check=True, capture_output=True, text=True)
        return {"status": "success", "message": f"All segments processed. Saved to '{OUTPUT_DIR}'."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"An error occurred: {str(e)}")

# --- Mount Static Directories ---
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
app.mount("/thumbnails", StaticFiles(directory=THUMBNAILS_DIR), name="thumbnails")