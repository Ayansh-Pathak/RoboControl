const UART_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const DEVICE_ID_STORAGE_KEY = 'microbitDeviceId';
const connectButton = document.getElementById('connectButton');
const connectionSymbol = document.querySelector('img[alt="Connection Symbol"]');

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch(error => {
        console.error('Service worker registration failed:', error);
    });
}

if (connectButton) {
    connectButton.addEventListener('click', async () => {
        if (connectionSymbol) {
            connectionSymbol.src = 'assets/connection_symbol-animated.svg';
        }

        function toggleSVG(){
            const conAnimated = document.getElementBy
        }
        if (!navigator.bluetooth || typeof navigator.bluetooth.requestDevice !== 'function') {
            window.alert('Bluetooth device selection is not supported by this browser.');
            return;
        }

        try {
            const device = await navigator.bluetooth.requestDevice({
                acceptAllDevices: true,
                optionalServices: [UART_SERVICE_UUID]
            });

            try {
                window.sessionStorage.setItem(DEVICE_ID_STORAGE_KEY, device.id);
            } catch (error) {
                const reason = error && error.message ? ` ${error.message}` : '';
                window.alert(`The device was selected, but its ID could not be saved.${reason}`);
                return;
            }

            window.location.href = 'mainPage.html';
        } catch (error) {
            if (error && error.name === 'NotFoundError') {
                return;
            }
            const reason = error && (error.message || error.name);
            const detail = reason ? ` ${reason}` : '';
            window.alert(`Unable to select a Bluetooth device.${detail} Check that Bluetooth is enabled and this page is served over HTTPS or localhost.`);
        }
    });
}