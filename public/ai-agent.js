(function() {

    const AdelAgentConfig = window.AdelAgentConfig = window.AdelAgentConfig || {};

    const logger = {
        log: function(message) {
            console.log(message);
        },
        error: function(message) {
            console.error(message);
        }
    }

    if(!AdelAgentConfig.token){
        logger.error('No token provided');
        return;
    }

    const loadCSS = async () => {
        const response = await fetch('ai-agent.css');
        const css = await response.text();
        const style = document.createElement('style');
        style.innerHTML = css;
        document.head.appendChild(style);
    }
    loadCSS();

    const SERVER_URL = `ws://localhost:3000/media-stream`;
    const BUFFER_SIZE = 8192;
    const BUFFER_INTERVAL = 1000;
    const SAMPLE_RATE = 24000;

    let WS_URL = new URL(SERVER_URL);
    WS_URL.searchParams.set('origin', AdelAgentConfig.origin);
    WS_URL.searchParams.set('language', AdelAgentConfig.language ?? document.documentElement.lang);

    if(AdelAgentConfig.token){
        WS_URL.searchParams.set('token', AdelAgentConfig.token);
    }
    if(AdelAgentConfig.voice){
        WS_URL.searchParams.set('voice', AdelAgentConfig.voice);
    }

    if(!AdelAgentConfig.hide_button){
        const button = document.createElement('button');
        button.innerHTML = 'Adel';
        button.classList.add('adel-agent-button');
        button.onclick = () => {
            window.adelAgent.toggle();
        }
        document.body.appendChild(button);
    }

    
    const helpers = {
        arrayBufferToBase64: function(buffer) {
            return window.btoa(String.fromCharCode(...new Uint8Array(buffer)));
        },
        arrayBufferToAudioData: function(buffer) {
            return Float32Array.from(new Int16Array(buffer), value => value / 0x8000);
        },
        base64ToArrayBuffer: function(base64) {
            const binaryString = window.atob(base64);
            const len = binaryString.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) {
                bytes[i] = binaryString.charCodeAt(i);
            }
            return bytes.buffer;
        }
    }

    class AdelAgent {
        constructor() {
            this.buffer = [];
            this.bufferSize = 0;
            this.bufferInterval = null;
            this.ws = null;
            this.initialized = false;
            this.playing = false;
            this.queue = [];
            this.audioContext = null;
            this.mediaStreamSource = null;
        }
        start() {
            if (this.initialized) {
                return;
            }
            this.initWebSocket();
            this.initAudio().then(() => {
                this.initialized = true;
                this.bufferInterval = setInterval(() => {
                    if (this.buffer.length > 0) {
                        this.flush();
                    }
                }, BUFFER_INTERVAL);
            })
            
        }
        stop() {
            clearInterval(this.bufferInterval);
        
            this.ws?.close();
            
            this.mediaStreamSource?.disconnect();
            this.audioContext?.close();

            this.bufferInterval = null;
            this.buffer = [];
            this.bufferSize = 0;
            this.queue = [];
            this.ws = null;
            this.mediaStreamSource = null;
            this.audioContext = null;

            this.initialized = false;
        }
        toggle() {
            if (this.initialized) {
                this.stop();
            } else {
                this.start();
            }
        }
        async initAudio() {
            const mediaStream = await navigator.mediaDevices.getUserMedia({ 
                audio: { 
                    sampleRate: SAMPLE_RATE,
                    channelCount: 1,
                    echoCancellation: true,
                    autoGainControl: true,
                    noiseSuppression: true,
                },
                video: false 
            });

            this.audioContext = new window.AudioContext({ sampleRate: SAMPLE_RATE });
            await this.audioContext.audioWorklet.addModule('audio-processor.js');

            const audioWorkletNode = new AudioWorkletNode(this.audioContext, 'audio-processor');
            audioWorkletNode.port.onmessage = this.processAudioData.bind(this);

            this.mediaStreamSource = this.audioContext.createMediaStreamSource(mediaStream);
            this.mediaStreamSource.connect(audioWorkletNode);
        }
        processAudioData(event) {
            const pcm16Data = new Int16Array(event.data);
            this.buffer.push(pcm16Data);
            this.bufferSize += pcm16Data.length * 2;
    
            if (this.bufferSize >= BUFFER_SIZE) {
              this.flush();
            }
        }
        flush() {
            const totalLength = this.buffer.reduce((acc, chunk) => acc + chunk.length, 0);
            const mergedBuffer = new Int16Array(totalLength);

            let offset = 0;
            this.buffer.forEach((chunk) => {
                mergedBuffer.set(chunk, offset);
                offset += chunk.length;
            });
        
            this.sendMessage({ type: 'input_audio_buffer.append', audio: helpers.arrayBufferToBase64(mergedBuffer.buffer) });

            this.buffer = [];
            this.bufferSize = 0;
        }
        enqueueAudio(buffer){
            this.queue.push(helpers.arrayBufferToAudioData(buffer));
            if(!this.playing){
                this.play();
            }
        }
        play(){
            if(this.playing || this.queue.length === 0){
                return;
            }

            const audioData = this.queue.shift();
            if(!audioData){
                return;
            }
            this.playing = true;
            const audioBuffer = new AudioBuffer({
                length: audioData.length,
                sampleRate: SAMPLE_RATE,
                numberOfChannels: 1
            });
            audioBuffer.copyToChannel(audioData, 0);
            const source = new AudioBufferSourceNode(
                this.audioContext, {
                  buffer: audioBuffer,
                },
            );
            source.connect(this.audioContext.destination);
            source.start();

            source.onended = () => {
                this.playing = false;
                this.play();
            };
        }
        initWebSocket() {
            this.ws = new WebSocket(WS_URL.toString());
            this.ws.onmessage = this.handleWebSocketMessage.bind(this);
        }
        handleWebSocketMessage(message) {
            const event = JSON.parse(message.data);
            switch (event.type) {
            case 'response.audio.delta':
                this.enqueueAudio(helpers.base64ToArrayBuffer(event.delta));
                break;
            case 'conversation.item.created':
                if(event.item.type === 'function_call_output'){
                    const functionData = JSON.parse(event.item.output)
                    this.functionCall(functionData);
                }
                break;
            case 'response.audio_transcript.done':
                logger.log(`🤖: ${event.transcript}`);
                break;
            case 'conversation.item.input_audio_transcription.completed':
                logger.log(`😄: ${event.transcript}`);
                break;
            case 'error':
                logger.log(event.error);
                if (this.initialized) this.stop();
                if (event.code === 'session_expired') this.disconnect();
                break;
            default:
                //logger.log(event);
                break;
            }
        }
        disconnect() {
            if(this.ws){
                this.ws.close();
            }
        }
        sendMessage(message) {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                this.ws.send(JSON.stringify(message));
            }
        }
        functionCall(data){
            const { callable, callable_type } = data;
            if(callable_type === 'function'){
                (new Function(callable))();
            }
        }
    }

    window.adelAgent = new AdelAgent();
    if(AdelAgentConfig.auto_start){
        window.adelAgent.start();
    }
})(window, document);