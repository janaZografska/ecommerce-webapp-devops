import React from 'react';
import ReactDOM from 'react-dom';
import './index.css';
import App from './app/App';
import { unregister } from './registerServiceWorker';
import { BrowserRouter as Router } from 'react-router-dom';

ReactDOM.render(
    <Router>
        <App />
    </Router>, 
    document.getElementById('root')
);

// API navigations must reach the server instead of the offline SPA fallback.
unregister();
