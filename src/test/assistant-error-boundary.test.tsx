import {afterEach,expect,test,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import AssistantErrorBoundary from '../components/AssistantErrorBoundary';

afterEach(()=>{cleanup();});

test('assistant failure leaves sibling page content available',()=>{
 const log=vi.spyOn(console,'error').mockImplementation(()=>{});
 const Broken=()=>{throw new Error('Simulated widget crash');};
 render(<><h1>Business website</h1><AssistantErrorBoundary><Broken/></AssistantErrorBoundary></>);
 expect(screen.getByRole('heading',{name:'Business website'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Restart Aspen'})).toBeTruthy();log.mockRestore();
});

test('restart remounts the child and recovers when the failure is transient',()=>{
 const log=vi.spyOn(console,'error').mockImplementation(()=>{});
 let shouldThrow=true;
 const Flaky=()=>{if(shouldThrow) throw new Error('Transient widget crash'); return <p>Assistant ready</p>;};
 render(<AssistantErrorBoundary><Flaky/></AssistantErrorBoundary>);
 expect(screen.getByRole('button',{name:'Restart Aspen'})).toBeTruthy();
 shouldThrow=false;
 fireEvent.click(screen.getByRole('button',{name:'Restart Aspen'}));
 expect(screen.getByText('Assistant ready')).toBeTruthy();
 expect(screen.queryByRole('alert')).toBeNull();
 log.mockRestore();
});

test('a child that keeps failing converts the card to a dismissible notice instead of looping forever',()=>{
 const log=vi.spyOn(console,'error').mockImplementation(()=>{});
 const Broken=()=>{throw new Error('Permanent widget crash');};
 render(<><h1>Business website</h1><AssistantErrorBoundary><Broken/></AssistantErrorBoundary></>);
 // Initial failure, then two restarts that each re-fail.
 fireEvent.click(screen.getByRole('button',{name:'Restart Aspen'}));
 fireEvent.click(screen.getByRole('button',{name:'Restart Aspen'}));
 // Third consecutive failure: Restart is no longer offered — Dismiss is.
 expect(screen.queryByRole('button',{name:'Restart Aspen'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Dismiss'}));
 // The card is gone and the page around it stays fully usable.
 expect(screen.queryByRole('alert')).toBeNull();
 expect(screen.getByRole('heading',{name:'Business website'})).toBeTruthy();
 log.mockRestore();
});
