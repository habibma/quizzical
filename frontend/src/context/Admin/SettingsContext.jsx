import { createContext, useContext, useState, useEffect } from 'react';
import { defaultSettings } from '../../config/defaultSettings';
import {
    getPlatformSettings,
    updatePlatformSettings,
} from '../../services/backendService';

const SettingsContext = createContext();
const DEFAULT_ACTION_BUTTON_STYLE = 'text';

export const SettingsProvider = ({ children }) => {

    const loadSettings = () => {
        try {
            const savedSettings = localStorage.getItem('quizSettings');
            return savedSettings ? JSON.parse(savedSettings) : defaultSettings;
        } catch (error) {
            console.error('Error loading settings from localStorage:', error);
            return defaultSettings;
        }
    }

    const [settings, setSettings] = useState(loadSettings());
    const [actionButtonStyle, setActionButtonStyle] = useState(DEFAULT_ACTION_BUTTON_STYLE);
    const [actionButtonStyleLoading, setActionButtonStyleLoading] = useState(true);
    const [actionButtonStyleError, setActionButtonStyleError] = useState('');

    useEffect(() => {
        localStorage.setItem('quizSettings', JSON.stringify(settings));
    }, [settings]);

    useEffect(() => {
        let isMounted = true;

        getPlatformSettings()
            .then((platformSettings) => {
                if (!['icon', 'text'].includes(platformSettings.actionButtonStyle)) {
                    throw new Error('The server returned an invalid action button style.');
                }

                if (isMounted) {
                    setActionButtonStyle(platformSettings.actionButtonStyle);
                    setActionButtonStyleError('');
                }
            })
            .catch((error) => {
                console.error('Error loading platform settings:', error);
                if (isMounted) {
                    setActionButtonStyleError(error.message || 'Unable to load platform settings.');
                }
            })
            .finally(() => {
                if (isMounted) setActionButtonStyleLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, []);

    const saveActionButtonStyle = async (style) => {
        try {
            const platformSettings = await updatePlatformSettings({ actionButtonStyle: style });
            setActionButtonStyle(platformSettings.actionButtonStyle);
            setActionButtonStyleError('');
            return platformSettings.actionButtonStyle;
        } catch (error) {
            setActionButtonStyleError(error.message || 'Unable to update platform settings.');
            throw error;
        }
    };

    return (
        <SettingsContext.Provider
            value={{
                settings,
                setSettings,
                actionButtonStyle,
                actionButtonStyleLoading,
                actionButtonStyleError,
                saveActionButtonStyle,
            }}
        >
            {children}
        </SettingsContext.Provider>
    );
}

export function useSettings() {
    const context = useContext(SettingsContext);
    if (!context) {
        throw new Error("useSettings must be used within a SettingsProvider");
    }
    return context;
}
