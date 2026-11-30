import { useEffect, useState } from 'react'
import { useSettings } from '../../../context/Admin/SettingsContext'

import Input from '../../../components/ui/Input'
import Button from '../../../components/ui/Button/Button'
import AdminPageHeader from '../../../components/ui/AdminPageHeader/AdminPageHeader'

import { defaultSettings } from '../../../config/defaultSettings'

import './Settings.css'

const Settings = () => {

  const {
    settings,
    setSettings,
    actionButtonStyle,
    actionButtonStyleLoading,
    actionButtonStyleError,
    saveActionButtonStyle,
    quizPresentationMode,
    quizPresentationModeLoading,
    quizPresentationModeError,
    saveQuizPresentationMode,
  } = useSettings();
  const [inputs, setInputs] = useState(settings);
  const [isSaved, setIsSaved] = useState(false);
  const [actionButtonStyleInput, setActionButtonStyleInput] = useState(actionButtonStyle);
  const [isActionButtonStyleSaved, setIsActionButtonStyleSaved] = useState(false);
  const [isSavingActionButtonStyle, setIsSavingActionButtonStyle] = useState(false);
  const [actionButtonStyleSaveError, setActionButtonStyleSaveError] = useState('');
  const [quizPresentationModeInput, setQuizPresentationModeInput] = useState(quizPresentationMode);
  const [isQuizPresentationModeSaved, setIsQuizPresentationModeSaved] = useState(false);
  const [isSavingQuizPresentationMode, setIsSavingQuizPresentationMode] = useState(false);
  const [quizPresentationModeSaveError, setQuizPresentationModeSaveError] = useState('');

  const isDirty = JSON.stringify(inputs) !== JSON.stringify(settings);
  const isActionButtonStyleDirty = actionButtonStyleInput !== actionButtonStyle;
  const isQuizPresentationModeDirty = quizPresentationModeInput !== quizPresentationMode;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setIsSaved(false);
    setInputs(prevInputs => ({
      ...prevInputs,
      [name]: type === 'checkbox' ? checked : type === 'number' ? Number(value) : value
    }));
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    setSettings(inputs);
    setIsSaved(true);
  }

  const handleActionButtonStyleChange = (event) => {
    setActionButtonStyleInput(event.target.value);
    setIsActionButtonStyleSaved(false);
    setActionButtonStyleSaveError('');
  };

  const handleSaveActionButtonStyle = async (event) => {
    event.preventDefault();
    setIsSavingActionButtonStyle(true);
    setActionButtonStyleSaveError('');

    try {
      await saveActionButtonStyle(actionButtonStyleInput);
      setIsActionButtonStyleSaved(true);
    } catch (error) {
      setActionButtonStyleSaveError(error.message || 'Unable to save the action button style.');
    } finally {
      setIsSavingActionButtonStyle(false);
    }
  };

  const handleSaveQuizPresentationMode = async (event) => {
    event.preventDefault();
    setIsSavingQuizPresentationMode(true);
    setQuizPresentationModeSaveError('');

    try {
      await saveQuizPresentationMode(quizPresentationModeInput);
      setIsQuizPresentationModeSaved(true);
    } catch (error) {
      setQuizPresentationModeSaveError(error.message || 'Unable to save the quiz presentation mode.');
    } finally {
      setIsSavingQuizPresentationMode(false);
    }
  };

  useEffect(() => {
    setInputs(settings);
  }, [settings]);

  useEffect(() => {
    setActionButtonStyleInput(actionButtonStyle);
  }, [actionButtonStyle]);

  useEffect(() => {
    setQuizPresentationModeInput(quizPresentationMode);
  }, [quizPresentationMode]);


  return (
    <div className='settings'>
      <AdminPageHeader
        eyebrow="Platform administration"
        title="Settings"
        description="Manage defaults and policies that apply across the platform."
        classNames={{
          root: 'settings-header',
          eyebrow: 'eyebrow',
          description: 'lead',
        }}
      />
      <div className='settings-sections'>
        <section className='settings-panel settings-panel--active'>
          <div className='panel-heading'>
            <div>
              <p className='eyebrow'>Active configuration</p>
              <h2>Quiz Defaults</h2>
              <p>Set the starting rules used when learners create a custom quiz.</p>
            </div>
            <span className='panel-status'>Available</span>
          </div>
          <div className='settings-grid'>
            <form onSubmit={handleSubmit} className='settings-form'>
              <div className='settings-section'>
                <div className='section-heading'>
                  <h3>Default quiz rules</h3>
                  <p>Learners can adjust these choices before starting.</p>
                </div>
                <div className='form-fields'>
                  <Input type='number' min='1' max='50' id='numQuestions' name='numQuestions' value={inputs.numQuestions} onChange={handleChange} label='Default question count' />
                  <Input as='select' id='difficulty' name='difficulty' value={inputs.difficulty} onChange={handleChange} label='Default difficulty' options={[{ value: 'any', label: 'Any Difficulty' }, { value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }]} />
                  <Input as='select' id='questionType' name='questionType' value={inputs.questionType} onChange={handleChange} label='Default question type' options={[{ value: 'any', label: 'Any Type' }, { value: 'multiple', label: 'Multiple Choice' }, { value: 'boolean', label: 'True-False' }]} />
                </div>
              </div>
              <div className='form-actions'>
                <Button className='form-btn' type='submit' disabled={!isDirty} text={isSaved ? 'Saved' : 'Save Changes'} />
              </div>
            </form>
            <aside className='settings-summary' aria-label='Current quiz defaults'>
              <p className='eyebrow'>Current setup</p>
              <h3>Ready to play</h3>
              <p className='summary-copy'>New custom quizzes will start with these choices.</p>
              <dl>
                <div><dt>Questions</dt><dd>{inputs.numQuestions}</dd></div>
                <div><dt>Difficulty</dt><dd>{inputs.difficulty === 'any' ? 'Any' : inputs.difficulty}</dd></div>
                <div><dt>Format</dt><dd>{inputs.questionType === 'any' ? 'Any type' : inputs.questionType === 'boolean' ? 'True-False' : 'Multiple choice'}</dd></div>
              </dl>
              {isSaved && <p className='saved-message' role='status'>Defaults saved successfully.</p>}
            </aside>
          </div>
        </section>

        <section className='settings-panel settings-panel--active'>
          <div className='panel-heading'>
            <div>
              <h2>Question presentation</h2>
              <p>Choose how questions appear to learners in every custom quiz.</p>
            </div>
            <span className='panel-status'>Available</span>
          </div>
          <div className='settings-grid'>
            <form onSubmit={handleSaveQuizPresentationMode} className='settings-form'>
              <div className='settings-section'>
                <div className='section-heading'>
                  <h3>Quiz layout</h3>
                  <p>This global setting applies to all learners and new quizzes.</p>
                </div>
                <div className='form-fields'>
                  <Input
                    as='select'
                    id='quizPresentationMode'
                    name='quizPresentationMode'
                    label='Question layout'
                    value={quizPresentationModeInput}
                    onChange={(event) => {
                      setQuizPresentationModeInput(event.target.value);
                      setIsQuizPresentationModeSaved(false);
                      setQuizPresentationModeSaveError('');
                    }}
                    disabled={quizPresentationModeLoading || isSavingQuizPresentationMode}
                    options={[
                      { value: 'all_at_once', label: 'All questions on one page' },
                      { value: 'one_at_a_time', label: 'One question at a time' },
                    ]}
                  />
                </div>
                {(quizPresentationModeError || quizPresentationModeSaveError) && (
                  <p className='settings-error' role='alert'>
                    {quizPresentationModeSaveError || `Unable to load platform settings: ${quizPresentationModeError}`}
                  </p>
                )}
              </div>
              <div className='form-actions'>
                <Button
                  className='form-btn'
                  type='submit'
                  disabled={quizPresentationModeLoading || isSavingQuizPresentationMode || !isQuizPresentationModeDirty}
                  text={isSavingQuizPresentationMode ? 'Saving...' : isQuizPresentationModeSaved ? 'Saved' : 'Save Changes'}
                />
              </div>
            </form>
            <aside className='settings-summary' aria-label='Current question presentation'>
              <p className='eyebrow'>Current setup</p>
              <h3>{quizPresentationMode === 'one_at_a_time' ? 'Focused quiz flow' : 'Full quiz overview'}</h3>
              <p className='summary-copy'>
                {quizPresentationMode === 'one_at_a_time'
                  ? 'Learners answer one question at a time and can move back to change earlier answers.'
                  : 'Learners see all quiz questions together and can answer them in any order.'}
              </p>
              <dl>
                <div>
                  <dt>Question layout</dt>
                  <dd>{quizPresentationMode === 'one_at_a_time' ? 'One at a time' : 'All on one page'}</dd>
                </div>
              </dl>
              {isQuizPresentationModeSaved && <p className='saved-message' role='status'>Question presentation saved successfully.</p>}
            </aside>
          </div>
        </section>

        <section className='settings-panel'>
          <div className='panel-heading'>
            <div><h2>Platform Policies</h2><p>Control shared quiz limits, question sources, and feature availability.</p></div>
            <span className='panel-status panel-status--planned'>Planned</span>
          </div>
          <ul className='planned-settings'><li>Maximum quiz length</li><li>Available question sources</li><li>Global feature flags</li></ul>
        </section>

        <section className='settings-panel settings-panel--active'>
          <div className='panel-heading'>
            <div><h2>Action button style</h2><p>Choose how record actions appear throughout the platform.</p></div>
            <span className='panel-status'>Available</span>
          </div>
          <div className='settings-grid'>
            <form onSubmit={handleSaveActionButtonStyle} className='settings-form'>
              <div className='settings-section'>
                <div className='section-heading'>
                  <h3>Record actions</h3>
                  <p>This setting applies to record list and card actions. Form controls keep their text labels.</p>
                </div>
                <div className='form-fields'>
                  <Input
                    as='select'
                    id='actionButtonStyle'
                    name='actionButtonStyle'
                    label='Button appearance'
                    value={actionButtonStyleInput}
                    onChange={handleActionButtonStyleChange}
                    disabled={actionButtonStyleLoading || isSavingActionButtonStyle}
                    options={[
                      { value: 'icon', label: 'Icon buttons' },
                      { value: 'text', label: 'Text buttons' },
                    ]}
                  />
                </div>
                {(actionButtonStyleError || actionButtonStyleSaveError) && (
                  <p className='settings-error' role='alert'>
                    {actionButtonStyleSaveError || `Unable to load platform settings: ${actionButtonStyleError}`}
                  </p>
                )}
              </div>
              <div className='form-actions'>
                <Button
                  className='form-btn'
                  type='submit'
                  disabled={actionButtonStyleLoading || isSavingActionButtonStyle || !isActionButtonStyleDirty}
                  text={isSavingActionButtonStyle ? 'Saving...' : isActionButtonStyleSaved ? 'Saved' : 'Save Changes'}
                />
              </div>
            </form>
            <aside className='settings-summary' aria-label='Current action button style'>
              <p className='eyebrow'>Current setup</p>
              <h3>Consistent actions</h3>
              <p className='summary-copy'>Record actions use {actionButtonStyle} buttons across the platform.</p>
              <dl>
                <div><dt>Appearance</dt><dd>{actionButtonStyle}</dd></div>
              </dl>
              {isActionButtonStyleSaved && <p className='saved-message' role='status'>Action button style saved successfully.</p>}
            </aside>
          </div>
        </section>

        <section className='settings-panel'>
          <div className='panel-heading'>
            <div><h2>Platform appearance</h2><p>Define the platform identity and default visual experience.</p></div>
            <span className='panel-status panel-status--planned'>Planned</span>
          </div>
          <ul className='planned-settings'><li>Default theme</li><li>Platform name and logo</li><li>Global branding</li></ul>
        </section>

        <section className='settings-panel'>
          <div className='panel-heading'>
            <div><h2>Integrations</h2><p>Manage connections to external services from one place.</p></div>
            <span className='panel-status panel-status--planned'>Planned</span>
          </div>
          <ul className='planned-settings'><li>API credentials</li><li>External services</li></ul>
        </section>

        <section className='settings-panel'>
          <div className='panel-heading'>
            <div><h2>System</h2><p>Configure operational behavior and platform data management.</p></div>
            <span className='panel-status panel-status--planned'>Planned</span>
          </div>
          <ul className='planned-settings'><li>Maintenance mode</li><li>Data and storage settings</li></ul>
        </section>
      </div>
    </div>
  )
}

export default Settings