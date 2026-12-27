import {BadRequestException,Body,Controller,Delete,Get,HttpCode,NotFoundException,Param,Put,Req,StreamableFile} from '@nestjs/common';
import type {Request} from 'express';
import {account,db} from './request-auth';
import {liveItem,requiredId} from './drive';

async function current(req:Request,id:string){
  const owner=(await account(req)).id;
  const file=await liveItem(db,owner,requiredId(id));
  if(!file?.object_key)throw new NotFoundException();
  return [owner,file.object_key];
}

async function asset(req:Request,id:string,column:'preview'|'poster'){
  const result=await db.query(`SELECT ${column} AS data FROM video_derivatives WHERE owner_id=$1 AND object_key=$2`,await current(req,id));
  if(!result.rowCount)throw new NotFoundException();
  const data=result.rows[0].data;
  return new StreamableFile(data,{type:column==='poster'?'image/webp':'video/mp4',length:data.length});
}

@Controller('videos')
export class VideoController{
  @Get(':id/preview')
  preview(@Req() req:Request,@Param('id') id:string){return asset(req,id,'preview');}

  @Get(':id/poster')
  poster(@Req() req:Request,@Param('id') id:string){return asset(req,id,'poster');}

  @Get(':id/job')
  async job(@Req() req:Request,@Param('id') id:string){
    const result=await db.query(`SELECT j.status,j.progress,j.failure_code,v.width,v.height,v.duration,v.space_saver
      FROM media_jobs j LEFT JOIN video_derivatives v USING(owner_id,object_key)
      WHERE j.owner_id=$1 AND j.object_key=$2 AND j.is_video`,await current(req,id));
    return result.rows[0]??{status:'unavailable'};
  }

  @Delete(':id/job')
  @HttpCode(204)
  async cancel(@Req() req:Request,@Param('id') id:string){
    const result=await db.query("DELETE FROM media_jobs WHERE owner_id=$1 AND object_key=$2 AND is_video AND status<>'ready'",await current(req,id));
    if(!result.rowCount)throw new NotFoundException();
  }

  @Get('space-saver')
  async preference(@Req() req:Request){
    const owner=(await account(req)).id;
    const {rows}=await db.query('SELECT space_saver FROM media_preferences WHERE owner_id=$1',[owner]);
    return {enabled:rows[0]?.space_saver??false};
  }

  @Put('space-saver')
  @HttpCode(204)
  async saver(@Req() req:Request,@Body() body:{enabled?:boolean}){
    const owner=(await account(req)).id;
    if(typeof body?.enabled!=='boolean')throw new BadRequestException('Choose a video quality');
    await db.query(`INSERT INTO media_preferences(owner_id,space_saver) VALUES($1,$2)
      ON CONFLICT(owner_id) DO UPDATE SET space_saver=EXCLUDED.space_saver`,[owner,body.enabled]);
  }
}
