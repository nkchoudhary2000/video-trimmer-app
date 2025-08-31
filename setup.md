
# Video Trimmer Application - Setup Guide

This guide provides step-by-step instructions to set up and run the Interactive Video Trimmer application on your local machine.

## Features

*   **Web-Based UI:** An easy-to-use interface that runs in your browser.
*   **Recursive Video Loading:** Automatically finds all video files within a parent directory and all its sub-folders.
*   **Interactive Trimming:** Select videos from a thumbnail panel, view them in a fixed-size player, and set start/end times visually.
*   **Multi-Segment Support:** Define multiple distinct clips from a single video file.
*   **Lossless Cutting:** Uses FFmpeg's stream copy feature to trim videos quickly without re-encoding, preserving original quality.
*   **Project Reset:** A one-click reset button to clear all saved segments, generated clips, and thumbnails for a fresh start.

## 1. Prerequisites

Before you begin, ensure you have the following software installed and configured correctly.

### 1.1. Python

This application requires Python 3.7 or newer.

*   **Download:** Go to the official Python website: [python.org/downloads/](https://www.python.org/downloads/)
*   **Installation (Windows):** During the installation process, it is **very important** to check the box that says **"Add Python to PATH"**.
*   **Verify Installation:** Open a new terminal (Command Prompt, PowerShell, or Terminal) and run the following command:
    ```bash
    python --version
    ```    You should see the installed Python version (e.g., `Python 3.11.5`).

### 1.2. FFmpeg

FFmpeg is the core engine used for all video processing tasks.

*   **Windows:**
    1.  Go to [ffmpeg.org/download.html](https://ffmpeg.org/download.html) and click the Windows icon.
    2.  Select a provider (e.g., "gyan.dev") and download a "full" build (usually a `.zip` file).
    3.  Extract the downloaded folder to a permanent location, such as `C:\ffmpeg`.
    4.  **Add FFmpeg to your System PATH:**
        *   Search for "Edit the system environment variables" in the Windows search bar and open it.
        *   Click the "Environment Variables..." button.
        *   Under "System variables", select the `Path` variable and click "Edit...".
        *   Click "New" and paste the path to the `bin` folder inside your FFmpeg directory (e.g., `C:\ffmpeg\bin`).
        *   Click OK on all windows to save.

*   **macOS (using Homebrew):**
    ```bash
    brew install ffmpeg
    ```

*   **Linux (Debian/Ubuntu):**
    ```bash
    sudo apt update && sudo apt install ffmpeg
    ```

*   **Verify Installation:** Open a **new terminal** and run:
    ```bash
    ffmpeg -version
    ```
    You should see information about your FFmpeg version and build.

## 2. Project Setup

Follow these steps to configure the project files.

### 2.1. Create Project Structure

1.  Create a main folder for the project, for example: `video_trimmer_project`.
2.  Inside this folder, create the required sub-folders and empty files. Your final structure should look like this:

    ```
    video_trimmer_project/
    ├── static/
    │   ├── index.html
    │   ├── script.js
    │   ├── style.css
    │   └── placeholder.png  (Optional, but recommended)
    │
    ├── source_videos/       (Create this folder to hold your videos)
    │
    └── main.py
    ```
    *Note: The `thumbnails/`, `final_clips/`, and `segments.csv` files/folders will be created automatically by the application when it first runs.*

### 2.2. Add the Code

Copy the source code provided in the previous steps into each of the corresponding files (`main.py`, `index.html`, `script.js`, `style.css`).

### 2.3. Install Python Libraries

The application depends on several Python packages.

1.  Open your terminal and navigate to the root of your project folder:
    ```bash
    cd path/to/your/video_trimmer_project
    ```
2.  Run the following command to install the required libraries:
    ```bash
    pip install "fastapi[all]" python-multipart aiofiles
    ```

## 3. Running the Application

### 3.1. Add Your Videos

Place any video files (and folders containing videos) that you want to trim inside the `source_videos/` directory.

### 3.2. Start the Backend Server

1.  Ensure your terminal is in the `video_trimmer_project` directory.
2.  Run the following command to start the web server:
    ```bash
    uvicorn main:app --reload
    ```
3.  The terminal will show that the server is running, typically on `http://127.0.0.1:8000`. **Keep this terminal window open**; closing it will stop the application.

### 3.3. Open the User Interface

1.  Open your web browser (e.g., Chrome, Firefox).
2.  Navigate to the following URL: `http://127.0.0.1:8000`

## 4. How to Use the Application

1.  **Paste Directory Path:** In your computer's file explorer, navigate to the folder containing your videos (e.g., `source_videos`). Copy the full path from the address bar.
2.  **Load Videos:** Paste this full path into the input box in the web UI and click the **"Load From Directory"** button. The application will find all videos and display their thumbnails on the left.
3.  **Select a Video:** Click on any thumbnail to load it into the main video player.
4.  **Trim a Segment:**
    *   Use the video player's timeline to find the desired start point.
    *   Click the **"Set Start"** button.
    *   Find the desired end point.
    *   Click the **"Set End"** button.
5.  **Save the Segment:** Click the **"Save Segment"** button. The segment is now logged in `segments.csv`, and a red marker will appear on the timeline below the player. You can save multiple segments for each video.
6.  **Process All Clips:** Once you have defined all your desired segments, click the **"Process All Segments"** button. The application will read the `segments.csv` file and generate all the trimmed clips.
7.  **Find Your Clips:** The final trimmed videos will be saved in the `final_clips/` folder inside your project directory.

## 5. Troubleshooting

*   **`'ffmpeg' is not recognized...` or `command not found: ffmpeg`:**
    *   This means FFmpeg is not installed or the PATH environment variable is not set correctly. Go back to step 1.2 and carefully follow the instructions for your operating system. Remember to open a **new** terminal after modifying the PATH.

*   **`'uvicorn' is not recognized...`:**
    *   The Python libraries were not installed correctly. Make sure you are in the correct project directory and run `pip install "fastapi[all]"` again.

*   **"Video directory not found" error in the UI:**
    *   The path you pasted is incorrect or has a typo. Double-check that you are using the full, absolute path to the directory.
    *   Windows Example: `C:\Users\YourName\Desktop\video_trimmer_project\source_videos`
    *   macOS/Linux Example: `/Users/YourName/Documents/video_trimmer_project/source_videos`

*   **Videos don't load or show a broken icon:**
    *   Check the terminal where `uvicorn` is running. It will often contain detailed error messages that can help diagnose the problem (e.g., file permissions, unsupported video formats).