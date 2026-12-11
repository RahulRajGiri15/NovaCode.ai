import ChatView from '@/components/custom/ChatView'
import CodeView from '@/components/custom/CodeView'
import WorkspaceAgent from '@/components/custom/WorkspaceAgent'
import React from 'react'

function Workspace() {
  return (
    <WorkspaceAgent>
      <div className='p-3 lg:pr-10 mt-3'>
        <div className='grid grid-cols-1 lg:grid-cols-3 gap-6 xl:gap-10'>
          <ChatView />
          <div className='lg:col-span-2 min-w-0'>
            <CodeView />
          </div>
        </div>
      </div>
    </WorkspaceAgent>
  )
}

export default Workspace
