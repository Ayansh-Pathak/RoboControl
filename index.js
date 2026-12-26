const UART_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const DEVICE_ID_STORAGE_KEY = 'microbitDeviceId';
const SERVICE_WORKER_PATH = 'service-worker.js';
const FUNCTION_TYPE = 'function';
const NOT_FOUND_ERROR = 'NotFoundError';
const ANIMATED_SYMBOL_PATH = 'assets/connection_symbol-animated.svg';
const STATIC_SYMBOL_PATH = 'assets/connection_symbol.svg';
const MAIN_PAGE_PATH = 'mainPage.html';

const connectButton = document.getElementById('connectButton');
const connectionSymbol = document.querySelector('img[alt="Connection Symbol"]');

function setConnectionSymbolAnimated(isAnimated) {
    if (connectionSymbol) {
        if (isAnimated) {
            connectionSymbol.src = ANIMATED_SYMBOL_PATH;
        } else {
            connectionSymbol.src = STATIC_SYMBOL_PATH;
        }
    }
}

/**
 * @typedef {Object} WebBluetoothApi
 * @property {function({acceptAllDevices?: boolean, optionalServices?: string[]}): Promise<any>} requestDevice
 */

/** @returns {WebBluetoothApi | undefined} */
function getBluetoothApi() {
    return Reflect.get(navigator, 'bluetooth');
}

function getMessageSuffix(error) {
    let suffix = '';
    if (error && error.message) {
        suffix = ` ${error.message}`;
    }
    return suffix;
}

function getErrorDetail(error) {
    let detail = '';
    if (error) {
        const reason = error.message || error.name;
        if (reason) {
            detail = ` ${reason}`;
        }
    }
    return detail;
}

function handleServiceWorkerError(error) {
    console.error('Service worker registration failed:', error);
}

function handlePageShow() {
    setConnectionSymbolAnimated(false);
    if (connectButton) {
        connectButton.disabled = false;
    }
}

function saveSelectedDeviceId(deviceId) {
    let saved = false;
    try {
        window.sessionStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
        saved = true;
    } catch (error) {
        const reason = getMessageSuffix(error);
        window.alert(`The device was selected, but its ID could not be saved.${reason}`);
    }
    return saved;
}

function handleSelectionError(error) {
    const isCancelled = Boolean(error && NOT_FOUND_ERROR === error.name);
    if (!isCancelled) {
        const detail = getErrorDetail(error);
        window.alert(`Unable to select a Bluetooth device.${detail} Check that Bluetooth is enabled and this page is served over HTTPS or localhost.`);
    }
}

async function handleConnectClick() {
    const bluetooth = getBluetoothApi();
    if (bluetooth && FUNCTION_TYPE === typeof bluetooth.requestDevice) {
        connectButton.disabled = true;
        setConnectionSymbolAnimated(true);
        try {
            const device = await bluetooth.requestDevice({
                acceptAllDevices: true,
                optionalServices: [UART_SERVICE_UUID]
            });
            const saved = saveSelectedDeviceId(device.id);
            if (saved) {
                window.location.href = MAIN_PAGE_PATH;
            }
        } catch (error) {
            handleSelectionError(error);
        } finally {
            setConnectionSymbolAnimated(false);
            connectButton.disabled = false;
        }
    } else {
        window.alert('Bluetooth device selection is not supported by this browser.');
    }
}

function initializeLandingPage() {
    window.addEventListener('pageshow', handlePageShow);

    if ('serviceWorker' in navigator) {
        const registrationPromise = navigator.serviceWorker.register(SERVICE_WORKER_PATH);
        registrationPromise.catch(handleServiceWorkerError);
    }

    if (connectButton) {
        connectButton.addEventListener('click', handleConnectClick);
    }
}

initializeLandingPage();
