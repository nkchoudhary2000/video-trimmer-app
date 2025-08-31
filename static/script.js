document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements (add reset button) ---
    const videoDirInput = document.getElementById('video-dir');
    const loadVideosBtn = document.getElementById('load-videos-btn');
    const thumbnailPanel = document.getElementById('thumbnail-panel');
    const mainVideoPlayer = document.getElementById('main-video-player');
    const setStartBtn = document.getElementById('set-start-btn');
    const startTimeInput = document.getElementById('start-time-input');
    const setEndBtn = document.getElementById('set-end-btn');
    const endTimeInput = document.getElementById('end-time-input');
    const saveSegmentBtn = document.getElementById('save-segment-btn');
    const finalCutBtn = document.getElementById('final-cut-btn');
    const resetBtn = document.getElementById('reset-btn'); // New element
    const statusMessage = document.getElementById('status-message');
    const timelineMarkers = document.getElementById('timeline-markers');

    let currentVideoFile = null;

    // --- Helper Functions (no changes) ---
    const formatTime = (seconds) => {
        const h = Math.floor(seconds / 3600).toString().padStart(2, '0');
        const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
        const s = Math.floor(seconds % 60).toString().padStart(2, '0');
        const ms = Math.floor((seconds - Math.floor(seconds)) * 1000).toString().padStart(3, '0');
        return `${h}:${m}:${s}.${ms}`;
    };
    
    const timeToSeconds = (timeStr) => {
        if (!timeStr) return 0;
        const parts = timeStr.split(/[:.]/);
        return (+parts[0]) * 3600 + (+parts[1]) * 60 + (+parts[2]) + ((+parts[3] || 0) / 1000);
    };

    // --- API Calls (add reset function) ---
    const fetchVideos = async () => {
        const dirPath = videoDirInput.value;
        if (!dirPath) {
            alert('Please enter a video directory path.');
            return;
        }
        statusMessage.textContent = 'Loading videos from all sub-folders...';
        try {
            const response = await fetch('/api/list_videos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ directory_path: dirPath })
            });
            if (!response.ok) throw new Error(`Error: ${response.statusText}`);
            const videos = await response.json();
            displayThumbnails(videos);
            statusMessage.textContent = `${videos.length} videos found. Select a video to begin.`;
            finalCutBtn.disabled = false;
        } catch (error) {
            console.error('Failed to load videos:', error);
            statusMessage.textContent = `Failed to load videos. Make sure the path is correct.`;
        }
    };
    
    const fetchSegments = async (filename) => {
        try {
            // Encode the component twice to handle slashes in filenames correctly
            const encodedFilename = encodeURIComponent(filename);
            const response = await fetch(`/api/get_segments/${encodedFilename}`);
            if (!response.ok) return;
            const segments = await response.json();
            updateTimelineMarkers(segments);
        } catch (error) {
            console.error('Failed to get segments:', error);
        }
    };

    // --- UI Update Functions (no major changes) ---
    const displayThumbnails = (videos) => {
        thumbnailPanel.innerHTML = '';
        videos.forEach(video => {
            const item = document.createElement('div');
            item.className = 'thumbnail-item';
            item.dataset.filename = video.filename;
            item.innerHTML = `<img src="${video.thumbnail_url}" alt="${video.filename}"><p>${video.filename}</p>`;
            item.addEventListener('click', () => selectVideo(video.filename, item));
            thumbnailPanel.appendChild(item);
        });
    };
    
    const selectVideo = (filename, element) => {
        currentVideoFile = filename;
        document.querySelectorAll('.thumbnail-item').forEach(el => el.classList.remove('active'));
        element.classList.add('active');
        
        mainVideoPlayer.src = `/video_content/${encodeURIComponent(filename)}`;
        
        resetTrimmer();
        fetchSegments(filename);
    };
    
    const updateTimelineMarkers = (segments) => { /* ... no changes ... */ };
    const resetTrimmer = () => { /* ... no changes ... */ };
    const checkSaveButton = () => { /* ... no changes ... */ };

    // --- Event Listeners (add listener for reset button) ---
    loadVideosBtn.addEventListener('click', fetchVideos);
    setStartBtn.addEventListener('click', () => { /* ... no changes ... */ });
    setEndBtn.addEventListener('click', () => { /* ... no changes ... */ });
    saveSegmentBtn.addEventListener('click', async () => { /* ... no changes ... */ });
    finalCutBtn.addEventListener('click', async () => { /* ... no changes ... */ });
    mainVideoPlayer.addEventListener('loadedmetadata', () => { /* ... no changes ... */ });

    // New Event Listener for the Reset Button
    resetBtn.addEventListener('click', async () => {
        const isConfirmed = confirm(
            "Are you sure you want to reset?\nThis will permanently delete 'segments.csv' and all clips in the 'final_clips' folder."
        );

        if (isConfirmed) {
            statusMessage.textContent = 'Resetting application...';
            try {
                const response = await fetch('/api/reset', { method: 'POST' });
                const result = await response.json();
                if (!response.ok) throw new Error(result.detail);
                
                // Clear the UI
                thumbnailPanel.innerHTML = '';
                mainVideoPlayer.src = '';
                videoDirInput.value = '';
                resetTrimmer();
                timelineMarkers.innerHTML = '';
                finalCutBtn.disabled = true;
                statusMessage.textContent = 'Application has been reset. Enter a new directory path to start again.';
            } catch (error) {
                statusMessage.textContent = `Error during reset: ${error.message}`;
            }
        }
    });
});