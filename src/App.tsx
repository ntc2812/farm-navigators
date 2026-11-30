import { GameProvider, useGame, useScreen } from '@/game/store';
import { ToastProvider } from '@/components/ui/toast';
import Home from '@/screens/Home';
import Scenario from '@/screens/Scenario';
import Game from '@/screens/Game';
import Result from '@/screens/Result';

function Screens() {
  const [screen, go] = useScreen();
  const { dispatch } = useGame();
  switch (screen) {
    case 'scenario':
      return <Scenario onStart={() => { dispatch({ type: 'start' }); go('play'); }} />;
    case 'play':
      return <Game onFinish={() => go('result')} />;
    case 'result':
      return <Result />;
    default:
      return <Home />;
  }
}

export default function App() {
  return (
    <GameProvider>
      <ToastProvider>
        <Screens />
      </ToastProvider>
    </GameProvider>
  );
}
