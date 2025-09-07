document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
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
    const resetBtn = document.getElementById('reset-btn');
    const statusMessage = document.getElementById('status-message');
    const timelineMarkers = document.getElementById('timeline-markers');
    const segmentsContainer = document.getElementById('segments-container');

    // --- State Management ---
    let currentVideoFile = null;
    let currentSegments = []; // Holds segments for the active video
    let segmentPlaybackEndTime = null; // For playing a single segment

    // --- Helper Functions ---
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
        if (parts.length < 3) return 0;
        return (+parts[0] || 0) * 3600 + (+parts[1] || 0) * 60 + (+parts[2] || 0) + ((+parts[3] || 0) / 1000);
    };

    // --- API Calls ---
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
            finalCutBtn.disabled = videos.length === 0;
        } catch (error) {
            console.error('Failed to load videos:', error);
            statusMessage.textContent = `Failed to load videos. Make sure the path is correct.`;
        }
    };
    
    const fetchSegments = async (filename) => {
        try {
            const encodedFilename = encodeURIComponent(filename);
            const response = await fetch(`/api/get_segments/${encodedFilename}`);
            if (!response.ok) throw new Error('Failed to fetch segments');
            currentSegments = await response.json();
            updateTimelineMarkers();
            renderSegmentsTable();
        } catch (error) {
            console.error('Failed to get segments:', error);
            currentSegments = [];
            updateTimelineMarkers();
            renderSegmentsTable();
        }
    };
    
    const syncSegmentsWithBackend = async () => {
        if (!currentVideoFile) return;
        try {
            statusMessage.textContent = 'Syncing segments...';
            const response = await fetch('/api/update_all_segments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    filename: currentVideoFile,
                    segments: currentSegments
                })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.detail);
            statusMessage.textContent = 'Segments synced successfully.';
            updateTimelineMarkers();
            renderSegmentsTable();
        } catch (error) {
            statusMessage.textContent = `Error syncing segments: ${error.message}`;
        }
    };

    // --- UI Update Functions ---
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
    
    const updateTimelineMarkers = () => {
        timelineMarkers.innerHTML = '';
        const duration = mainVideoPlayer.duration;
        if (!duration || !currentSegments) return;

        currentSegments.forEach(segment => {
            const startSeconds = timeToSeconds(segment.start_time);
            const endSeconds = timeToSeconds(segment.end_time);
            const startPercent = (startSeconds / duration) * 100;
            const widthPercent = ((endSeconds - startSeconds) / duration) * 100;
            const marker = document.createElement('div');
            marker.className = 'marker';
            marker.style.left = `${startPercent}%`;
            marker.style.width = `${widthPercent}%`;
            timelineMarkers.appendChild(marker);
        });
    };
    
    const renderSegmentsTable = () => {
        segmentsContainer.innerHTML = '';
        if (currentSegments.length === 0) {
            return;
        }

        const table = document.createElement('table');
        table.id = 'segments-table';
        table.innerHTML = `
            <thead>
                <tr>
                    <th>Start Time</th>
                    <th>End Time</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody></tbody>
        `;
        const tbody = table.querySelector('tbody');

        currentSegments.forEach((segment, index) => {
            const row = tbody.insertRow();
            row.innerHTML = `
                <td><input type="text" value="${segment.start_time}" data-index="${index}" data-type="start_time"></td>
                <td><input type="text" value="${segment.end_time}" data-index="${index}" data-type="end_time"></td>
                <td class="actions-cell">
                    <button class="play-segment-btn" data-index="${index}">Play</button>
                    <button class="update-segment-btn" data-index="${index}">Update</button>
                    <button class="delete-segment-btn" data-index="${index}">Delete</button>
                </td>
            `;
        });
        
        segmentsContainer.appendChild(table);
    };

    const resetTrimmer = () => {
        startTimeInput.value = '';
        endTimeInput.value = '';
        setStartBtn.disabled = true;
        setEndBtn.disabled = true;
        saveSegmentBtn.disabled = true;
    };
    
    const checkSaveButton = () => {
        const start = timeToSeconds(startTimeInput.value);
        const end = timeToSeconds(endTimeInput.value);
        saveSegmentBtn.disabled = !(start < end);
    };

    // --- Event Listeners ---
    loadVideosBtn.addEventListener('click', fetchVideos);

    setStartBtn.addEventListener('click', () => {
        startTimeInput.value = formatTime(mainVideoPlayer.currentTime);
        checkSaveButton();
    });

    setEndBtn.addEventListener('click', () => {
        endTimeInput.value = formatTime(mainVideoPlayer.currentTime);
        checkSaveButton();
    });

    saveSegmentBtn.addEventListener('click', () => {
        const newSegment = {
            start_time: startTimeInput.value,
            end_time: endTimeInput.value,
        };
        currentSegments.push(newSegment);
        currentSegments.sort((a, b) => timeToSeconds(a.start_time) - timeToSeconds(b.start_time));
        
        syncSegmentsWithBackend();
        
        startTimeInput.value = '';
        endTimeInput.value = '';
        checkSaveButton();
    });
    
    finalCutBtn.addEventListener('click', async () => {
        const dirPath = videoDirInput.value;
        if (!dirPath) {
            alert('The video directory path is required to process the final clips.');
            return;
        }
        if (confirm("Are you sure you want to process all saved segments into final video clips?")) {
            statusMessage.textContent = 'Processing... This may take a while.';
            finalCutBtn.disabled = true;
            try {
                const response = await fetch('/api/final_cut', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ directory_path: dirPath })
                });
                const result = await response.json();
                if (!response.ok) throw new Error(result.detail);
                statusMessage.textContent = result.message;
            } catch (error) {
                statusMessage.textContent = `Error during final cut: ${error.message}`;
            } finally {
                finalCutBtn.disabled = false;
            }
        }
    });
    
    mainVideoPlayer.addEventListener('loadedmetadata', () => {
        setStartBtn.disabled = false;
        setEndBtn.disabled = false;
        if (currentVideoFile) {
            fetchSegments(currentVideoFile);
        }
    });

    mainVideoPlayer.addEventListener('timeupdate', () => {
        if (segmentPlaybackEndTime && mainVideoPlayer.currentTime >= segmentPlaybackEndTime) {
            mainVideoPlayer.pause();
            segmentPlaybackEndTime = null;
        }
    });

    segmentsContainer.addEventListener('click', (e) => {
        const target = e.target;
        const index = target.dataset.index;

        if (index === undefined) return;

        if (target.classList.contains('play-segment-btn')) {
            const segment = currentSegments[index];
            const startTime = timeToSeconds(segment.start_time);
            segmentPlaybackEndTime = timeToSeconds(segment.end_time);
            mainVideoPlayer.currentTime = startTime;
            mainVideoPlayer.play();
        }
        
        if (target.classList.contains('delete-segment-btn')) {
            if (confirm('Are you sure you want to delete this segment?')) {
                currentSegments.splice(index, 1);
                syncSegmentsWithBackend();
            }
        }

        if (target.classList.contains('update-segment-btn')) {
            const tableRows = segmentsContainer.querySelectorAll('tbody tr');
            const updatedSegmentsFromTable = [];
            tableRows.forEach(row => {
                const start = row.querySelector('input[data-type="start_time"]').value;
                const end = row.querySelector('input[data-type="end_time"]').value;
                updatedSegmentsFromTable.push({ start_time: start, end_time: end });
            });
            currentSegments = updatedSegmentsFromTable;
            currentSegments.sort((a, b) => timeToSeconds(a.start_time) - timeToSeconds(b.start_time));
            syncSegmentsWithBackend();
        }
    });

    resetBtn.addEventListener('click', async () => {
        if (confirm("Are you sure? This will delete 'segments.csv', all final clips, and thumbnails.")) {
            statusMessage.textContent = 'Resetting application...';
            try {
                const response = await fetch('/api/reset', { method: 'POST' });
                const result = await response.json();
                if (!response.ok) throw new Error(result.detail);
                
                thumbnailPanel.innerHTML = '';
                mainVideoPlayer.src = '';
                videoDirInput.value = '';
                resetTrimmer();
                timelineMarkers.innerHTML = '';
                segmentsContainer.innerHTML = '';
                finalCutBtn.disabled = true;
                currentSegments = [];
                statusMessage.textContent = 'Application has been reset. Enter a new directory path to start again.';
            } catch (error) {
                statusMessage.textContent = `Error during reset: ${error.message}`;
            }
        }
    });
});